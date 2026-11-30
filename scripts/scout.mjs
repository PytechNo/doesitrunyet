// Scout: refreshes every tracked repo and lists new candidate repos for review.
// Writes data/status.json only; claims and proof in data/projects.json stay hand-edited.
// Node 20+, no dependencies. Set GITHUB_TOKEN to lift GitHub's anonymous rate limit.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fpsOf, gpuKey, alive } from '../assets/board.js';

const DATA = new URL('../data/', import.meta.url);
const API = 'https://api.github.com';
const HEADERS = { 'User-Agent': 'doesitrunyet-scout', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) HEADERS.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

// Download lures and fake "PC builds" use these words; real ports don't.
const SPAM = /download|free|crack|torrent|installer|\bapk\b|stable[-_ ]?pc|pc[-_ ]?stable|official[-_ ]?port/i;
export const looksLikeSpam = r => SPAM.test(`${r.full_name} ${r.description ?? ''}`);

const gh = (path, accept) => fetch(API + path, { headers: accept ? { ...HEADERS, Accept: accept } : HEADERS });

async function refresh(repo, prev = {}) {
  const res = await gh(`/repos/${repo}`);
  if (res.status === 404) return { ...prev, state: 'gone' };
  if (res.status === 451) return { ...prev, state: 'dmca' };
  if (!res.ok) throw new Error(`${repo}: HTTP ${res.status}`);
  const r = await res.json();
  const readme = await gh(`/repos/${repo}/readme`, 'application/vnd.github.raw');
  const hash = readme.ok ? createHash('sha256').update(await readme.text()).digest('hex').slice(0, 16) : null;
  return {
    state: r.archived ? 'archived' : 'ok',
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    license: r.license?.spdx_id ?? null,
    readmeHash: hash,
    // Tells the page the claims we wrote may be stale until someone re-reads the README.
    readmeChangedAt: prev.readmeHash && hash !== prev.readmeHash ? new Date().toISOString() : prev.readmeChangedAt ?? null,
  };
}

async function discover(queries, known) {
  const found = new Map();
  for (const q of queries) {
    // GitHub search leaves forks out unless asked; most ports are VIctory forks, so take the popular ones.
    const res = await gh(`/search/repositories?q=${encodeURIComponent(`${q} fork:true`)}&sort=stars&per_page=30`);
    if (!res.ok) { console.warn(`search "${q}": HTTP ${res.status}`); continue; }
    for (const r of (await res.json()).items) {
      if (known.has(r.full_name.toLowerCase()) || (r.fork && r.stargazers_count < 100) || r.size < 1000 || r.stargazers_count < 10 || looksLikeSpam(r)) continue;
      found.set(r.full_name, { repo: r.full_name, stars: r.stargazers_count, pushedAt: r.pushed_at, description: (r.description ?? '').slice(0, 160) });
    }
  }
  return [...found.values()].sort((a, b) => b.stars - a.stars);
}

// Hardware reports: issues where people say how fast a port ran on their PC, from the port's own repo
// or from our "Submit a run" form (.github/ISSUE_TEMPLATE/run.yml, label "run").
// The scout only suggests them; a human checks each one and copies it into data/reports.json.
const REPORT_LABELS = ['report', 'performance', 'run'];
const SITE_REPO = 'PytechNo/doesitrunyet';
// The first line under an issue-form heading such as "### GPU and driver"; GitHub writes "_No response_" for a skipped field.
const field = (text, name) => new RegExp(`^###\\s*${name}[^\\n]*\\n+([^\\n]+)`, 'im').exec(text)?.[1].trim().replace(/^_No response_$/, '') || undefined;
// "owner/name" from "owner/name", "https://github.com/owner/name.git" or an issue URL.
const repoOf = s => /(?:github\.com\/)?([\w.-]+\/[\w.-]+)/.exec(s ?? '')?.[1].replace(/\.git$/, '');
// "RAM: **16 GB**", "32 GB DDR5", "64GB of RAM"; never VRAM.
const RAM = /\bRAM\W{0,6}(\d{1,3})\s*GB|(\d{1,3})\s*GB\W{0,6}(?:of\s+)?(?:RAM|DDR\d)\b/i;
// The fixed test's boxes in run.yml, each of which must be ticked: 1440p upscaled to 4K, no frame generation, no ray tracing, the 60-second drive.
const TEST = ['Rendered at 1440p', 'Frame generation off', 'Ray tracing off', 'I drove for 60 seconds'];

export function parseReport({ html_url, title, body, created_at, user }) {
  const text = `${body ?? ''}\n${title}`;
  const sys = field(text, 'CPU, RAM');
  const m = RAM.exec(sys ?? text) ?? (sys && /(\d{1,3})\s*GB/i.exec(sys));
  const ram = m ? Number(m.slice(1).find(Boolean)) : null;
  const home = repoOf(html_url), ours = home?.toLowerCase() === SITE_REPO.toLowerCase();
  const avg = Number(/\d+(?:\.\d+)?/.exec(field(text, 'Average fps') ?? '')?.[0]);
  const build = field(text, 'VIctory release') ?? field(text, 'Port build');
  return {
    url: html_url,
    by: user?.login ?? null, // so the reviewer keeps one report per person per card
    title: title.slice(0, 120),
    // Runs from our form name their port; a port's own issues are about that port.
    port: ours ? repoOf(field(text, 'Port repo')) ?? null : home ?? null,
    gpu: gpuKey(field(text, 'GPU') ?? text),
    ram: ram >= 4 && ram <= 512 ? ram : null,
    fps: avg || fpsOf({ fps: text }) || null,
    build: /v20\d\d\.\d\d\.\d\d\.\d\d/.exec(build ?? text)?.[0] ?? build?.slice(0, 40) ?? null,
    date: created_at.slice(0, 10),
    // Only our form's runs with every test box ticked count for the ranking.
    standard: ours && TEST.every(t => new RegExp(`^- \\[x\\] ${t}`, 'im').test(text)),
  };
}

async function findReports(sources, known, tracked) {
  const found = new Map();
  for (const repo of sources) for (const label of REPORT_LABELS) for (let page = 1; page <= 20; page++) {
    const res = await gh(`/repos/${repo}/issues?labels=${label}&state=all&per_page=100&page=${page}`);
    if (!res.ok) throw new Error(`${repo} issues: HTTP ${res.status}`);
    const items = await res.json();
    for (const i of items) if (!i.pull_request && !known.has(i.html_url)) found.set(i.html_url, parseReport(i));
    if (items.length < 100) break;
  }
  // A report the page can use needs a card, a frame rate and a live tracked port, spelled as projects.json spells it.
  return [...found.values()].map(r => ({ ...r, port: tracked.get(r.port?.toLowerCase())?.repo }))
    .filter(r => r.gpu && r.fps && r.port).sort((a, b) => b.date.localeCompare(a.date));
}

// PortWatch Lab: every tester there plays at 1440p upscaled to 4K without frame generation,
// so one card's frame rates compare across ports. Only tracked, live projects are kept.
const LAB = 'https://portwatch-vi.xyz/api/lab/';

// [{ card, n, median }] from the Lab's stats (frame rates in the game world, ray tracing off) → { "RTX 3060": { n, fps } }.
export function labCards(byCard) {
  const cards = {};
  for (const x of byCard) {
    const key = gpuKey(x.card), n = Number(x.n), fps = Number(x.median), c = cards[key];
    if (!key || !(n > 0) || !(fps > 0 && fps < 1000)) continue;
    // shortcut: "RTX 3060 12GB" and "8GB" share a key, so their medians are averaged by report count; fetch raw reports if that ever matters.
    cards[key] = c ? { n: c.n + n, fps: Math.round(((c.fps * c.n + fps * n) / (c.n + n)) * 10) / 10 } : { n, fps };
  }
  return cards;
}

async function findLab(tracked) {
  const lab = path => fetch(LAB + path, { headers: { 'User-Agent': HEADERS['User-Agent'] } })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`PortWatch ${path}: HTTP ${r.status}`))));
  const ports = [];
  for (const b of (await lab('builds')).builds) {
    const p = b.status === 'testing' && tracked.get(String(b.repo).toLowerCase());
    if (!p) continue;
    const stats = await lab(`stats/${encodeURIComponent(b.id)}`);
    // total: every report on this build there (30 days, any card, ray tracing on or off), shown beside its medians.
    ports.push({ repo: p.repo, name: p.name, total: stats.totals?.reports, cards: labCards(stats.modes?.off?.fps?.byCard ?? []) });
  }
  return { updated: new Date().toISOString(), ports };
}

async function main() {
  const { projects, ignore, queries } = JSON.parse(await readFile(new URL('projects.json', DATA), 'utf8'));
  const reports = JSON.parse(await readFile(new URL('reports.json', DATA), 'utf8'));
  const old = JSON.parse(await readFile(new URL('status.json', DATA), 'utf8').catch(() => '{}'));
  const repos = {};
  for (const { repo } of projects) {
    // A failed refresh keeps the last good data instead of blanking the row.
    try { repos[repo] = await refresh(repo, old.repos?.[repo]); }
    catch (e) { console.warn(e.message); repos[repo] = old.repos?.[repo] ?? {}; }
  }
  const known = new Set([...projects.map(p => p.repo), ...ignore].map(s => s.toLowerCase()));
  const candidates = await discover(queries, known);
  const reviewed = new Set([...reports.reports.map(r => r.url), ...reports.ignore]);
  let reportCandidates;
  const live = new Map(projects.filter(p => alive(repos[p.repo] ?? {})).map(p => [p.repo.toLowerCase(), p]));
  try { reportCandidates = await findReports(reports.sources, reviewed, live); }
  catch (e) { console.warn(e.message); reportCandidates = old.reportCandidates ?? []; }
  let lab;
  try { lab = await findLab(live); }
  catch (e) { console.warn(e.message); lab = old.lab ?? null; }
  const status = { updated: new Date().toISOString(), repos, candidates, reportCandidates, lab };
  await writeFile(new URL('status.json', DATA), JSON.stringify(status, null, 1) + '\n');
  const down = Object.entries(repos).filter(([, r]) => r.state === 'gone' || r.state === 'dmca').map(([k]) => k);
  console.log(`Refreshed ${projects.length} repos, ${candidates.length} candidates, ${reportCandidates.length} reports to review, ${lab?.ports.length ?? 0} ports from PortWatch Lab.${down.length ? ` Down: ${down.join(', ')}` : ''}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
