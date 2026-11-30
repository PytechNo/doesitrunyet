// Scout: refreshes every tracked repo and lists new candidate repos for review.
// Writes data/status.json only; claims and proof in data/projects.json stay hand-edited.
// Node 20+, no dependencies. Set GITHUB_TOKEN to lift GitHub's anonymous rate limit.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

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
    const res = await gh(`/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=30`);
    if (!res.ok) { console.warn(`search "${q}": HTTP ${res.status}`); continue; }
    for (const r of (await res.json()).items) {
      if (known.has(r.full_name.toLowerCase()) || r.fork || r.size < 1000 || r.stargazers_count < 10 || looksLikeSpam(r)) continue;
      found.set(r.full_name, { repo: r.full_name, stars: r.stargazers_count, pushedAt: r.pushed_at, description: (r.description ?? '').slice(0, 160) });
    }
  }
  return [...found.values()].sort((a, b) => b.stars - a.stars);
}

async function main() {
  const { projects, ignore, queries } = JSON.parse(await readFile(new URL('projects.json', DATA), 'utf8'));
  const old = JSON.parse(await readFile(new URL('status.json', DATA), 'utf8').catch(() => '{}'));
  const repos = {};
  for (const { repo } of projects) {
    // A failed refresh keeps the last good data instead of blanking the row.
    try { repos[repo] = await refresh(repo, old.repos?.[repo]); }
    catch (e) { console.warn(e.message); repos[repo] = old.repos?.[repo] ?? {}; }
  }
  const known = new Set([...projects.map(p => p.repo), ...ignore].map(s => s.toLowerCase()));
  const candidates = await discover(queries, known);
  const status = { updated: new Date().toISOString(), repos, candidates };
  await writeFile(new URL('status.json', DATA), JSON.stringify(status, null, 1) + '\n');
  const down = Object.entries(repos).filter(([, r]) => r.state === 'gone' || r.state === 'dmca').map(([k]) => k);
  console.log(`Refreshed ${projects.length} repos, ${candidates.length} candidates.${down.length ? ` Down: ${down.join(', ')}` : ''}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
