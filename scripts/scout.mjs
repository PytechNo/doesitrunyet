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
const sha = s => createHash('sha256').update(s).digest('hex').slice(0, 16);

// README parts a project's own scripts rewrite on every commit, which say nothing new about how far it gets:
// blocks between <!-- name:start --> and <!-- name:end --> (or name-start / name-end), such as Vilocity's
// latest-run table and KLBF Lab's community wall, and lines listing 10 or more GitHub profiles (thank-you lists).
// prettier-ignore blocks stay in: people wrap their own tables in them.
// shortcut: a claim a maintainer puts inside such a block flags no re-check, so a re-check reads the whole README.
const AUTO_BLOCK = /<!--\s*(?!prettier-ignore)([\w-]+)[:-]start\b[^>]*-->[\s\S]*?<!--\s*\1[:-]end\s*-->/gi;
const PROFILE = /\]\(https:\/\/github\.com\/[\w-]+\/?\)/g;
export const normalizeReadme = text => text.replace(/\r\n?/g, '\n').replace(AUTO_BLOCK, '')
  .split('\n').filter(line => (line.match(PROFILE) ?? []).length < 10).join('\n');

// Bump when normalizeReadme changes. The first run after a bump compares raw hashes, so a rule change alone flags nothing.
const README_RULES = 2;

// text: the README, or null when the repo has none.
export function readmeFields(text, prev = {}, now = new Date().toISOString()) {
  const raw = text == null ? null : sha(text), hash = text == null ? null : sha(normalizeReadme(text));
  // Rule 1 stored the raw hash as readmeHash.
  const prevRaw = prev.readmeRawHash ?? (prev.readmeRules == null ? prev.readmeHash : undefined);
  const changed = prev.readmeHash != null && (prev.readmeRules === README_RULES ? hash !== prev.readmeHash : raw !== prevRaw);
  return {
    readmeHash: hash,
    readmeRawHash: raw,
    readmeRules: README_RULES,
    // Tells the page the claims we wrote may be stale until someone re-reads the README.
    readmeChangedAt: changed ? now : prev.readmeChangedAt ?? null,
  };
}

async function refresh(repo, prev = {}) {
  const res = await gh(`/repos/${repo}`);
  if (res.status === 404) return { ...prev, state: 'gone' };
  if (res.status === 451) return { ...prev, state: 'dmca' };
  if (!res.ok) throw new Error(`${repo}: HTTP ${res.status}`);
  const r = await res.json();
  const readme = await gh(`/repos/${repo}/readme`, 'application/vnd.github.raw');
  return {
    state: r.archived ? 'archived' : 'ok',
    stars: r.stargazers_count,
    pushedAt: r.pushed_at,
    license: r.license?.spdx_id ?? null,
    ...readmeFields(readme.ok ? await readme.text() : null, prev),
  };
}

// A project that moved off GitHub to a Forgejo host such as Codeberg or CodeFloe (projects.json "forge": "host/owner/name"):
// the same fields from that host's API. Its status stays under the project's repo, so its reports and runs keep their port.
// from says where it was read.
const forgeGet = (forge, path = '') =>
  fetch(`https://${forge.replace('/', '/api/v1/repos/')}${path}`, { headers: { 'User-Agent': HEADERS['User-Agent'], Accept: 'application/json' } });
// The host answering 500 for a moment mustn't read as "README removed" and flag a re-check; 404 is a real answer.
const forgeOk = async (forge, path) => {
  const res = await forgeGet(forge, path);
  if (!res.ok && res.status !== 404) throw new Error(`${forge}${path}: HTTP ${res.status}`);
  return res;
};

// README.md, else any README file at the top of the default branch, the way Forgejo picks the one it shows. null when there's none.
async function forgeReadme(forge) {
  let res = await forgeOk(forge, '/raw/README.md');
  if (res.status === 404) {
    const files = await forgeOk(forge, '/contents');
    const name = files.ok ? (await files.json()).find(f => f.type === 'file' && /^readme(\.\w+)?$/i.test(f.name))?.name : null;
    res = name ? await forgeOk(forge, `/raw/${encodeURIComponent(name)}`) : null;
  }
  return res?.ok ? res.text() : null;
}

export async function refreshForge(forge, prev = {}, now) {
  const res = await forgeGet(forge);
  if (res.status === 404) return { ...prev, state: 'gone' };
  if (res.status === 451) return { ...prev, state: 'dmca' };
  if (!res.ok) throw new Error(`${forge}: HTTP ${res.status}`);
  const r = await res.json(), from = forge;
  return {
    from,
    state: r.archived ? 'archived' : 'ok',
    stars: r.stars_count,
    // shortcut: Forgejo has no push time. updated_at moves on every push, and on some settings changes too.
    pushedAt: new Date(r.updated_at).toISOString(),
    license: r.licenses?.[0] ?? null, // Forgejo hosts often leave licenses out
    // The README read somewhere else until now (GitHub, or the host before) isn't compared with this one:
    // the move alone flags no re-check.
    // shortcut: so a change between the hand re-read and the first read here goes unflagged, as for a newly added project.
    ...readmeFields(await forgeReadme(forge), prev.from === from ? prev : {}, now),
  };
}

// Tracked projects by every name an issue or PortWatch Lab may give them, lowercased: the repo, the path of one that moved
// to a Forgejo host, and aka, the paths it had before (Darner's on Codeberg).
export const byName = projects => new Map(projects.flatMap(p =>
  [p.repo, p.forge?.replace(/^[^/]+\//, ''), ...(p.aka ?? [])].filter(Boolean).map(k => [k.toLowerCase(), p])));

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
// "owner/name" from "owner/name", "https://github.com/owner/name.git", a Codeberg or CodeFloe URL or an issue URL.
const repoOf = s => /(?:[\w-]+(?:\.[\w-]+)+\/)?([\w.-]+\/[\w.-]+)/.exec(s ?? '')?.[1].replace(/\.git$/, '');
// "RAM: **16 GB**", "32 GB DDR5", "64GB of RAM"; never VRAM.
const RAM = /\bRAM\W{0,6}(\d{1,3})\s*GB|(\d{1,3})\s*GB\W{0,6}(?:of\s+)?(?:RAM|DDR\d)\b/i;
// The first Ryzen or Intel Core named, written as PortWatch Lab writes it: "ryzen 7 5800x3d" gives "Ryzen 7 5800X3D",
// "Intel(R) Core(TM) i9-10900F" gives "Core i9-10900F". A generation alone ("i5 10th gen") gives nothing.
// shortcut: no Xeon, Threadripper or Apple chips; add them when a report names one.
const CPU = /\b(?:Ryzen\s+(AI\s+)?([3579])\s+((?:PRO|HX)\s+)?(\d{3,4})([A-Z][A-Z0-9]{0,2})?|Core\s*Ultra\s*([3579])\s*(\d{3})([A-Z]{1,2})?|i([3579])[\s-]*(\d{4,5})([A-Z]{1,3})?)\b/i;
export function cpuKey(s) {
  const m = CPU.exec(String(s ?? ''));
  if (!m) return null;
  const up = x => (x ?? '').toUpperCase();
  if (m[2]) return `Ryzen ${m[1] ? 'AI ' : ''}${m[2]} ${m[3] ? `${up(m[3].trim())} ` : ''}${m[4]}${up(m[5])}`;
  if (m[6]) return `Core Ultra ${m[6]} ${m[7]}${up(m[8])}`;
  return `Core i${m[9]}-${m[10]}${up(m[11])}`;
}
// The fixed test's box in run.yml (and the site's form, worker/index.js): 1440p upscaled to 4K, no frame generation,
// no ray tracing, 60 seconds outdoors.
const TEST = /^- \[x\] I followed the test/im;

export function parseReport({ html_url, title, body, created_at, user }) {
  const text = `${body ?? ''}\n${title}`;
  // Our forms ask for the CPU, RAM and OS apart; older issues put all three under "CPU, RAM and Windows version".
  const sys = field(text, 'RAM') ?? field(text, 'CPU, RAM');
  const m = RAM.exec(sys ?? text) ?? (sys && /(\d{1,3})\s*GB/i.exec(sys));
  const ram = m ? Number(m.slice(1).find(Boolean)) : null;
  const home = repoOf(html_url), ours = home?.toLowerCase() === SITE_REPO.toLowerCase();
  const avg = Number(/\d+(?:\.\d+)?/.exec(field(text, 'Average fps') ?? '')?.[0]);
  const build = field(text, 'VIctory release') ?? field(text, 'Port build');
  return {
    url: html_url,
    // So the reviewer keeps one report per person per card. Runs from the site's form are all filed by one token, so they name the tester.
    by: (ours && field(text, 'Your name')) || (user?.login ?? null),
    title: title.slice(0, 120),
    // Runs from our form name their port; a port's own issues are about that port.
    port: ours ? repoOf(field(text, 'Port repo')) ?? null : home ?? null,
    gpu: gpuKey(field(text, 'GPU') ?? text),
    cpu: cpuKey(field(text, 'CPU') ?? text),
    ram: ram >= 4 && ram <= 512 ? ram : null,
    fps: avg || fpsOf({ fps: text }) || null,
    build: /v20\d\d\.\d\d\.\d\d\.\d\d/.exec(build ?? text)?.[0] ?? build?.slice(0, 40) ?? null,
    date: created_at.slice(0, 10),
    // Only our forms' runs with the test box ticked and a screenshot count for the ranking.
    standard: ours && TEST.test(text) && !!field(text, 'Screenshot'),
  };
}

async function findReports(sources, known, tracked) {
  const found = new Map();
  for (const repo of sources) for (const label of REPORT_LABELS) for (let page = 1; page <= 20; page++) {
    const res = await gh(`/repos/${repo}/issues?labels=${label}&state=all&per_page=100&page=${page}`);
    // A taken-down or deleted source has no issues left: skip it, or every other source's new reports are lost too.
    if (res.status === 404 || res.status === 451) break;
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
// Since 16 December the Lab keeps ray tracing on only ("modes.on"): its ray-tracing-off mode is gone.
const LAB = 'https://portwatch-vi.xyz/api/lab/';
export const LAB_MODE = 'on';

// [{ card, n, median }] from the Lab's stats (frame rates in the game world, ray tracing on) → { "RTX 3060": { n, fps } }.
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

// The Lab names testers' CPUs only in each build's last 15 runs ("recent"), so labOnly adds them to the ones kept, newest first.
// shortcut: runs carry no id, so two identical runs in the same hour count once; fine while nothing counts them.
const labRun = ({ at, gpu, cpu, rt, reached, fps, low }) => ({ at, gpu, cpu, rt, reached, fps, low });
export function addRuns(kept = [], recent = []) {
  const seen = new Set(kept.map(r => JSON.stringify(r)));
  const fresh = recent.map(labRun).filter(r => Number.isFinite(r.at) && !seen.has(JSON.stringify(r)) && seen.add(JSON.stringify(r)));
  return [...fresh, ...kept].sort((a, b) => b.at - a.at);
}

// The tracked project a Lab build is, by its repo, or by its Lab id (projects.json "lab") for a build the Lab lists
// without one: Darner's is "darner", since its own repo is gone and the Lab won't name a mirror.
// A repo on another host counts by its owner/name: the Lab gives larp as git.larpcity.xyz/larpcity/larp.
export const labProject = (b, tracked) => b.status !== 'testing' ? undefined :
  tracked.get(String(repoOf(b.repo)).toLowerCase()) ?? [...tracked.values()].find(p => p.lab === b.id);

// Builds the Lab tests that no project in projects.json is (live or not) and that aren't skipped (ignored, or already a
// candidate): search missed larp, the Lab's top build. A build with no repo, like a torrent-only one, has nothing to review.
export const labCandidates = (builds, all, skip) => builds
  .filter(b => b.status === 'testing' && b.repo && !labProject(b, all) && !skip.has(String(b.repo).toLowerCase()))
  .map(b => ({ repo: b.repo, name: b.name, lab: b.id }));

// PortWatch's static scores file: per build, one frame rate with ray tracing on, its estimate for an RTX 4070-class PC,
// and the Lab score its homepage race ranks by. It's served even while the Lab's API is down.
const LAB_SCORES = 'https://portwatch-vi.xyz/data/community.json';

// PortWatch's race (its homepage, modeCounts in its lab-engine.js): a build counts once RACE_TESTERS testers ran it,
// every part of a Playable build's score is measured (frame rate, picture, memory), and its reports aren't under review
// for coming mostly from new accounts ("burst"). Counted builds rank by score, more testers first on a tie.
export const RACE_TESTERS = 25;
const RACE_PARTS = { perf: ['fps'], render: ['render'], memory: ['vramGb', 'ramGb'] };
export function labRace(b) {
  const m = b?.modes?.[LAB_MODE], main = b?.rt === LAB_MODE;
  const e = m?.lab ? m : main ? b : null;
  const score = Number(e?.lab?.score ?? m?.score), testers = Number(m?.testers ?? (main ? b.testers : 0)) || 0;
  if (!(score >= 0 && score <= 100)) return null;
  const has = v => v != null && v !== '' && Number.isFinite(+v);
  const missing = e?.lab?.playable && Object.entries(RACE_PARTS).some(([k, fields]) => !fields.some(f => has(e.gta?.[f])) && e.need?.[k] !== 0);
  return { score, testers, counts: testers >= RACE_TESTERS && !missing && !(m ? m.burst : main && b.burst) };
}

// { id: build } from that file → [{ repo, n, fps, score, testers, counts }] for the tracked ports it names, the way
// labProject matches them. fps is null when the Lab has no frame rate for a build yet; a build with neither is left out.
export const labEstimates = (builds, tracked) => Object.entries(builds ?? {}).flatMap(([id, b]) => {
  const p = labProject({ ...b, id }, tracked), m = b?.modes?.[LAB_MODE], n = Number(m?.reports) || 0, fps = Number(m?.fps);
  const ok = n > 0 && fps > 0 && fps < 1000, race = p && labRace(b);
  return p && (ok || race?.counts) ? [{ repo: p.repo, n, fps: ok ? fps : null, ...race }] : [];
});

// builds collects the Lab's whole list, for labCandidates.
async function findLab(tracked, runs = {}, builds = []) {
  const lab = path => fetch(LAB + path, { headers: { 'User-Agent': HEADERS['User-Agent'] } })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`PortWatch ${path}: HTTP ${r.status}`))));
  const ports = [];
  builds.push(...(await lab('builds')).builds);
  for (const b of builds) {
    const p = labProject(b, tracked);
    if (!p) continue;
    const stats = await lab(`stats/${encodeURIComponent(b.id)}`);
    // total: every report on this build there (30 days, any card), shown beside its medians.
    ports.push({ repo: p.repo, name: p.name, total: stats.totals?.reports, cards: labCards(stats.modes?.[LAB_MODE]?.fps?.byCard ?? []) });
    runs[p.repo] = addRuns(runs[p.repo], stats.recent);
  }
  return { updated: new Date().toISOString(), ports };
}

async function main() {
  const data = JSON.parse(await readFile(new URL('projects.json', DATA), 'utf8')), { ignore, queries } = data;
  const projects = data.projects.filter(p => p.repo); // a private build links a post instead: no repo to scout
  const reports = JSON.parse(await readFile(new URL('reports.json', DATA), 'utf8'));
  const old = JSON.parse(await readFile(new URL('status.json', DATA), 'utf8').catch(() => '{}'));
  const repos = {};
  for (const { repo, forge } of projects) {
    // A failed refresh keeps the last good data instead of blanking the row.
    try { repos[repo] = await (forge ? refreshForge(forge, old.repos?.[repo]) : refresh(repo, old.repos?.[repo])); }
    catch (e) { console.warn(e.message); repos[repo] = old.repos?.[repo] ?? {}; }
  }
  const known = new Set([...projects.map(p => p.repo), ...ignore].map(s => s.toLowerCase()));
  const candidates = await discover(queries, known);
  const reviewed = new Set([...reports.reports.map(r => r.url), ...reports.ignore]);
  let reportCandidates;
  const live = byName(projects.filter(p => alive(repos[p.repo] ?? {})));
  try { reportCandidates = await findReports(reports.sources, reviewed, live); }
  catch (e) { console.warn(e.message); reportCandidates = old.reportCandidates ?? []; }
  let lab;
  const builds = [];
  try { lab = await findLab(live, {}, builds); }
  catch (e) { console.warn(e.message); lab = old.lab ?? null; }
  let scores;
  try { scores = await fetch(LAB_SCORES, { headers: { 'User-Agent': HEADERS['User-Agent'] } }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`PortWatch scores: HTTP ${r.status}`)))); }
  catch (e) { console.warn(e.message); }
  const labEst = scores ? { updated: scores.updated, ports: labEstimates(scores.builds, live) } : old.labEstimates ?? null;
  // Lab builds first: testers already run them, so they're the ones most worth a look. The scores file lists them when the API is down.
  const listed = builds.length ? builds : Object.entries(scores?.builds ?? {}).map(([id, b]) => ({ ...b, id }));
  candidates.unshift(...labCandidates(listed, byName(projects), new Set([...known, ...candidates.map(c => c.repo.toLowerCase())])));
  const status = { updated: new Date().toISOString(), repos, candidates, reportCandidates, lab, labEstimates: labEst };
  await writeFile(new URL('status.json', DATA), JSON.stringify(status, null, 1) + '\n');
  const down = Object.entries(repos).filter(([, r]) => r.state === 'gone' || r.state === 'dmca').map(([k]) => k);
  console.log(`Refreshed ${projects.length} repos, ${candidates.length} candidates, ${reportCandidates.length} reports to review, ${lab?.ports.length ?? 0} ports from PortWatch Lab.${down.length ? ` Down: ${down.join(', ')}` : ''}`);
}

// `node scripts/scout.mjs lab`, every 30 minutes (.github/workflows/lab.yml): only the Lab's latest runs into lab-runs.json,
// since its busiest ports fill their 15 in 3 or 4 hours. Kept apart from status.json, which every visit loads, since it only grows.
// Live ports come from the last full scout's status.json, so it makes no GitHub calls.
async function labOnly() {
  const { projects } = JSON.parse(await readFile(new URL('projects.json', DATA), 'utf8'));
  const old = JSON.parse(await readFile(new URL('status.json', DATA), 'utf8').catch(() => '{}'));
  const runs = JSON.parse(await readFile(new URL('lab-runs.json', DATA), 'utf8').catch(() => '{}'));
  const before = Object.values(runs).flat().length;
  // A failed fetch keeps what was saved, and any port read before it, without failing the job every 30 minutes.
  try { await findLab(byName(projects.filter(p => p.repo && alive(old.repos?.[p.repo] ?? {}))), runs); }
  catch (e) { console.warn(e.message); }
  // One run per line, so each commit shows only the runs it added.
  await writeFile(new URL('lab-runs.json', DATA), `{\n${Object.entries(runs).map(([repo, rs]) => ` ${JSON.stringify(repo)}: [\n${rs.map(r => `  ${JSON.stringify(r)}`).join(',\n')}\n ]`).join(',\n')}\n}\n`);
  console.log(`Saved ${Object.values(runs).flat().length - before} new PortWatch Lab runs.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await (process.argv[2] === 'lab' ? labOnly() : main());
