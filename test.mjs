import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { REACH, POWER, REF_CARDS, EST_PC, repoUrl, wanted, verdict, byProgress, byPinned, byOptimized, optimized, measuredFps, raceOf, gpuKey, pcVerdict, portsOn, cardSlug, cardRows } from './assets/board.js';
import { looksLikeSpam, parseReport, cpuKey, labCards, addRuns, normalizeReadme, readmeFields, refreshForge, byName, labProject, labCandidates, labEstimates, labRace } from './scripts/scout.mjs';
import { cardPage, cardPages, cardIndex, sitemap } from './scripts/build.mjs';
import worker, { runIssue } from './worker/index.js';

const p = (repo, claimed, fps, extra) => ({ repo, claimed, fps, ...extra });

// The wanted level: how far the README says it gets, then how fast. A README's own frame rate stops at 3 stars.
const m = fps => ({ measured: { n: 31, fps } });
assert.equal(wanted(p('a', null)), 0);
assert.equal(wanted(p('a', 'menu', '30 fps in menus')), 1);
assert.equal(wanted(p('a', 'ingame', 'About 1 fps in the world')), 2);
assert.equal(wanted(p('a', 'ingame', '16–17 fps standing')), 3);
assert.equal(wanted(p('a', 'ingame', '26-30 fps rendered')), 3); // claimed, not measured
assert.equal(optimized({ ...p('a', 'ingame', '14.6–21.6 fps in the world'), gpu: 'RTX 5090' }), 15); // a range's first number, decimals too
assert.equal(wanted(p('a', 'mission', '30 fps')), 3);
assert.equal(wanted(p('a', 'ingame', '', m(26))), 4);
assert.equal(wanted(p('a', 'ingame', '', m(33))), 4); // fast, but no mission finished
assert.equal(wanted(p('a', 'mission', 'About 10 fps in the first mission')), 2);
assert.equal(wanted(p('a', 'mission', '', m(30))), 5);

assert.equal(verdict([p('a', 'ingame', '5 fps')]).word, 'Barely');
assert.equal(verdict([p('a', 'ingame', '26 fps'), p('b', 'mission', '2 fps')]).word, 'Sort of');
assert.equal(verdict([p('a', 'ingame', '', m(26)), p('b', 'mission', '2 fps')]).word, 'Almost');
assert.equal(verdict([p('a', 'mission', '', m(31))]).word, 'Yes');
// A taken-down repo can't carry the verdict.
assert.equal(verdict([p('a', 'mission', '', { state: 'dmca', ...m(31) })]).word, 'Not yet');
// Among the projects with the most stars, it names PortWatch's race leader, even if another measures faster; never one with fewer stars.
const leader = [p('fast', 'ingame', '', m(29)), p('raced', 'ingame', '', { ...m(26), race: { score: 92.5, testers: 644 } }), p('raced-slow', 'ingame', '', { ...m(20), race: { score: 99, testers: 9 } })];
assert.deepEqual([verdict(leader).top.repo, verdict(leader).word], ['raced', 'Almost']);
assert.equal(verdict([p('none', null), p('also-none', null)]).word, 'Not yet');

// Gone repos sink; the wanted level beats GitHub stars; a tie goes to GitHub stars, not fps.
const order = [
  p('popular-slow', 'ingame', '1 fps', { stars: 14000 }),
  p('gone', 'mission', '30 fps', { state: 'gone' }),
  p('fast-few-stars', 'ingame', '33 fps', { stars: 54 }),
  p('fast-many-stars', 'ingame', '26 fps', { stars: 10651 }),
].sort(byProgress).map(x => x.repo);
assert.deepEqual(order, ['fast-many-stars', 'fast-few-stars', 'popular-slow', 'gone']);

// Measured beats claimed: the Lab's frame rate sets the stars both ways.
assert.equal(wanted(p('a', 'ingame', '26–30 fps on an RTX 5070', m(15))), 3);
assert.equal(wanted(p('a', 'ingame', '10 fps', m(26))), 4);
assert.equal(wanted(p('a', 'ingame', '20 fps', m(9))), 2);
assert.equal(wanted(p('a', 'menu', '30 fps in menus', m(40))), 1); // reach still comes from the README
// Measured ports go first among equal stars, fastest first, then the rest by GitHub stars,
// so a bigger README claim can't pass a measured port.
const measuredOrder = [
  p('popular', 'ingame', '16 fps', { stars: 10000 }),
  p('big-claim', 'ingame', '30 fps', { stars: 264 }),
  p('slow-measured', 'ingame', '30 fps', { stars: 5, ...m(15) }),
  p('fast-measured', 'ingame', '20 fps', { stars: 1, ...m(17) }),
].sort(byProgress).map(x => x.repo);
assert.deepEqual(measuredOrder, ['fast-measured', 'slow-measured', 'popular', 'big-claim']);
// Pinned rows go first in pin order, unless taken down; the rest keep byProgress.
const pinnedOrder = [
  p('fast-measured', 'ingame', '20 fps', m(17)), p('second', 'ingame', '30 fps', { pin: 2 }),
  p('first', 'ingame', '', { pin: 1, ...m(15) }), p('gone-pin', 'ingame', '', { pin: 3, state: 'gone' }),
].sort(byPinned).map(x => x.repo);
assert.deepEqual(pinnedOrder, ['first', 'second', 'fast-measured', 'gone-pin']);
// The board follows PortWatch's race: the ports it counts first, best score first, more testers on a tie, then the rest by
// byProgress. A taken-down port still sinks, and a pin still goes above the race.
const race = (score, testers) => ({ race: { score, testers } });
const raceOrder = [
  p('fast-measured', 'mission', '', { stars: 900, ...m(31) }),
  p('third', 'ingame', '', race(86.5, 837)),
  p('second', 'ingame', '', race(92.5, 127)),
  p('first', 'ingame', '', race(92.5, 644)),
  p('gone', 'ingame', '', { state: 'dmca', ...race(99, 999) }),
].sort(byPinned).map(x => x.repo);
assert.deepEqual(raceOrder, ['first', 'second', 'third', 'fast-measured', 'gone']);
assert.equal([p('raced', 'ingame', '', race(99, 99)), p('pinned', 'ingame', '', { pin: 1 })].sort(byPinned)[0].repo, 'pinned');
const raceEst = { ports: [{ repo: 'a/x', n: 30, fps: 23, score: 88, testers: 30, counts: true }, { repo: 'b/y', n: 9, fps: 20, score: 95, testers: 9, counts: false }] };
assert.deepEqual(raceOf(raceEst, 'a/x'), { score: 88, testers: 30 });
assert.equal(raceOf(raceEst, 'b/y'), null); // not counted yet
assert.equal(raceOf(undefined, 'a/x'), null);
// The Lab median on a reference card counts from 3 testers up.
const [NV, AMD] = REF_CARDS;
const labRef = { ports: [{ repo: 'a/x', total: 50, cards: { [NV]: { n: 3, fps: 15 } } }, { repo: 'b/y', cards: { [NV]: { n: 2, fps: 30 } } }] };
assert.deepEqual(measuredFps([], labRef, 'a/x'), { n: 3, fps: 15, total: 50, card: NV, source: 'lab' }); // total: all its Lab tests
assert.equal(measuredFps([], labRef, 'b/y'), null);
assert.equal(measuredFps([], labRef, 'c/z'), null);
assert.equal(measuredFps(undefined, undefined, 'a/x'), null);
// The AMD card counts too; with both, the first card in REF_CARDS wins.
const labAmd = { ports: [{ repo: 'a/x', total: 9, cards: { [AMD]: { n: 4, fps: 30 } } }, { repo: 'b/y', total: 9, cards: { [AMD]: { n: 3, fps: 23 }, [NV]: { n: 3, fps: 18 } } }] };
assert.deepEqual(measuredFps([], labAmd, 'a/x'), { n: 4, fps: 30, total: 9, card: AMD, source: 'lab' });
assert.equal(measuredFps([], labAmd, 'b/y').card, NV);
// Our own fixed-test runs on a reference card beat the Lab from 3 runs up. Free-settings reports,
// other cards and other ports' runs don't count.
const run = (port, fps, extra) => ({ port, gpu: NV, fps, standard: true, ...extra });
const runs = [run('a/x', 20), run('a/x', 22), run('a/x', 30), run('a/x', 90, { standard: false }), run('a/x', 90, { gpu: 'RTX 5090' }), run('b/y', 90)];
assert.deepEqual(measuredFps(runs, labRef, 'a/x'), { n: 3, fps: 22, card: NV, source: 'ours' });
assert.deepEqual(measuredFps(runs.slice(1), labRef, 'a/x'), { n: 3, fps: 15, total: 50, card: NV, source: 'lab' }); // 2 runs: the Lab still counts
assert.equal(measuredFps(runs, labRef, 'b/y'), null); // one run, and the Lab has 2
// Our runs on either card beat the Lab on either card.
const amdRuns = [19, 21, 24].map(fps => run('b/y', fps, { gpu: AMD }));
assert.deepEqual(measuredFps(amdRuns, labAmd, 'b/y'), { n: 3, fps: 21, card: AMD, source: 'ours' });
for (const card of REF_CARDS) assert.equal(gpuKey(card), card);
// With no median on a test card, PortWatch's reference-PC estimate counts, from 3 tests up; any test-card median beats it.
const est = { ports: [{ repo: 'a/x', n: 352, fps: 26.7 }, { repo: 'c/z', n: 352, fps: 26.7 }, { repo: 'd/w', n: 2, fps: 40 }] };
assert.deepEqual(measuredFps([], undefined, 'c/z', est), { n: 352, fps: 26.7, card: EST_PC, source: 'estimate' });
assert.equal(measuredFps([], labRef, 'a/x', est).source, 'lab');
assert.equal(measuredFps([], undefined, 'd/w', est), null);
assert.equal(measuredFps([], undefined, 'n/f', { ports: [{ repo: 'n/f', n: 30, fps: null, score: 18, testers: 30, counts: true }] }), null); // raced, no frame rate yet
assert.equal(wanted({ claimed: 'ingame', fps: '20 fps', measured: measuredFps([], undefined, 'c/z', est) }), 4);

// The optimized score: fps scaled up to an RTX 5090, so a weaker test card counts for more.
assert.equal(optimized(p('a', 'ingame', 'About 22 fps on an RTX 3060', { gpu: 'RTX 3060' })), 88);
assert.equal(optimized(p('a', 'mission', '24 fps', { gpu: 'RTX 5090' })), 24);
assert.equal(optimized(p('a', 'ingame', '22 fps')), null); // no test card named
assert.equal(optimized(p('a', 'ingame', '14 fps', { gpu: 'RX 6800' })), null); // card not in the table
assert.equal(optimized(p('a', 'menu', '30 fps in menus', { gpu: 'RTX 3060' })), null); // not in the world
const opt = [
  p('fast-big-card', 'mission', '24 fps', { gpu: 'RTX 5090', stars: 35 }),
  p('no-card', 'ingame', '25 fps', { stars: 50 }),
  p('gone', 'ingame', '30 fps', { gpu: 'RTX 3060', state: 'gone' }),
  p('small-card', 'ingame', '16 fps', { gpu: 'RTX 3060', stars: 1800 }),
].sort(byOptimized).map(x => x.repo);
assert.deepEqual(opt, ['small-card', 'fast-big-card', 'no-card', 'gone']);

assert.ok(looksLikeSpam({ full_name: 'x/GTA6-NVIDIA-PC-STABLE' }));
assert.ok(looksLikeSpam({ full_name: 'x/y', description: 'Free PS5 emulator fork. Play GTA VI on Windows' }));
assert.ok(!looksLikeSpam({ full_name: 'voidopcode/vilocity', description: 'Xbox Series X|S games running natively on Windows.' }));

// README re-checks: parts a project's scripts rewrite on every commit don't count as a change; claims do.
const thanks = n => `**Thanks (${n}):** ` + Array.from({ length: n }, (_, i) => `[u${i}](https://github.com/u${i})`).join(', ');
const readme = (fps, run, wall, live) => [
  '# Port', `| Frame rate | ${fps} fps at 1080p |`,
  '<!-- status:start (written by a script on every commit; edits here are overwritten) -->',
  `| Latest run | ${run} fps |`, '<!-- status:end -->',
  '<!-- community:start -->', `## Community (${wall})`, '<!-- community:end -->',
  '<!-- live-start -->', `Median ${live} fps, still running`, '<!-- live-end -->',
  'Thanks to [a](https://github.com/a) and [b](https://github.com/b) for the fix.', thanks(wall),
].join('\r\n');
const base = readme(25, 17.8, 219, 14.5);
assert.equal(normalizeReadme(base), '# Port\n| Frame rate | 25 fps at 1080p |\n\n\n\nThanks to [a](https://github.com/a) and [b](https://github.com/b) for the fix.');
const now = '2026-12-01T03:00:00.000Z', v2 = readmeFields(base, {}, now);
assert.equal(v2.readmeChangedAt, null); // the first time a README is seen
assert.equal(readmeFields(readme(25, 26.6, 222, 15.1), v2, now).readmeChangedAt, null); // only the auto parts moved
assert.equal(readmeFields(readme(30, 17.8, 219, 14.5), v2, now).readmeChangedAt, now); // the claim moved
assert.equal(readmeFields(null, v2, now).readmeChangedAt, now); // the README went away
const table = '<!-- prettier-ignore-start -->\n| 20 fps |\n<!-- prettier-ignore-end -->';
assert.equal(normalizeReadme(table), table); // a hand-written table people keep from their formatter
// The first run after a rule change compares raw hashes, the way the last run stored them.
const v1 = { readmeHash: createHash('sha256').update(base).digest('hex').slice(0, 16), readmeChangedAt: '2026-11-30T21:00:00.000Z' };
assert.equal(readmeFields(base, v1, now).readmeChangedAt, '2026-11-30T21:00:00.000Z');
assert.equal(readmeFields(readme(25, 26.6, 219, 14.5), v1, now).readmeChangedAt, now);

// A project on a Forgejo host (CodeFloe here): the scout reads the same fields from the host's API, and the board links it there.
const CB = 'https://codefloe.com/api/v1/repos/TrustNo1/Darner', darner = { stars_count: 190, updated_at: '2026-12-02T08:42:39+01:00', archived: false };
// repo: the repo's answer, or a status code. files: README files at the top of the branch, each its text or a status code.
const forge = async (repo, files, prev) => {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async url => {
    seen.push(url = String(url));
    const file = url.startsWith(`${CB}/raw/`) ? files[decodeURIComponent(url.slice(CB.length + 5))] : undefined;
    if (url === CB) return typeof repo === 'number' ? new Response('', { status: repo }) : Response.json(repo);
    if (url === `${CB}/contents`) return Response.json(Object.keys(files).map(name => ({ name, type: 'file' })));
    return file == null ? new Response('', { status: 404 }) : typeof file === 'number' ? new Response('', { status: file }) : new Response(file);
  };
  try { return { out: await refreshForge('codefloe.com/TrustNo1/Darner', prev, now), seen }; } finally { globalThis.fetch = real; }
};
const fromGitHub = { state: 'dmca', stars: 11423, pushedAt: '2026-12-01T18:34:55Z', license: 'GPL-3.0', readmeHash: 'x', readmeRawHash: 'x', readmeRules: 2, readmeChangedAt: '2026-11-30T21:00:00.000Z' };
const moved = await forge(darner, { 'README.md': base }, fromGitHub);
// The move alone flags no re-check: a README read on GitHub isn't compared with the one on the new host.
assert.deepEqual(moved.out, { from: 'codefloe.com/TrustNo1/Darner', state: 'ok', stars: 190, pushedAt: '2026-12-02T07:42:39.000Z', license: null, ...readmeFields(base, {}, now) });
assert.deepEqual(moved.seen, [CB, `${CB}/raw/README.md`]);
// Nor one from another Forgejo host: Darner moved from Codeberg to CodeFloe.
const fromCodeberg = { ...moved.out, from: 'codeberg.org/TrustNo1-Coder/Darner', readmeHash: 'x', readmeRawHash: 'x', readmeChangedAt: null };
assert.equal((await forge(darner, { 'README.md': base }, fromCodeberg)).out.readmeChangedAt, null);
// From then on the same README rules as on GitHub: parts a script rewrites don't count, claims do.
assert.equal((await forge(darner, { 'README.md': readme(25, 26.6, 222, 15.1) }, moved.out)).out.readmeChangedAt, null);
assert.equal((await forge(darner, { 'README.md': readme(30, 17.8, 219, 14.5) }, moved.out)).out.readmeChangedAt, now);
const lower = await forge(darner, { 'readme.md': base }, moved.out); // another README name, found the way Forgejo finds it
assert.equal(lower.out.readmeHash, moved.out.readmeHash);
assert.deepEqual(lower.seen, [CB, `${CB}/raw/README.md`, `${CB}/contents`, `${CB}/raw/readme.md`]);
assert.equal((await forge(darner, {}, moved.out)).out.readmeChangedAt, now); // the README went away
await assert.rejects(forge(darner, { 'README.md': 502 }, moved.out)); // the host down isn't "README gone": the last good data stays
assert.equal((await forge({ ...darner, archived: true }, { 'README.md': base }, moved.out)).out.state, 'archived');
assert.deepEqual((await forge(404, {}, moved.out)).out, { ...moved.out, state: 'gone' });
assert.deepEqual((await forge(451, {}, moved.out)).out, { ...moved.out, state: 'dmca' });
await assert.rejects(forge(500, {}, moved.out), /codefloe\.com\/TrustNo1\/Darner: HTTP 500/);
// Its reports and runs keep the GitHub repo's name; an issue or PortWatch Lab may give the forge path or an older one (aka).
const named = byName([{ repo: 'trustno1-coder/VIctory-NVIDIA', forge: 'codefloe.com/TrustNo1/Darner', aka: ['TrustNo1-Coder/Darner'] }, { repo: 'a/b' }]);
assert.deepEqual([...named.keys()], ['trustno1-coder/victory-nvidia', 'trustno1/darner', 'trustno1-coder/darner', 'a/b']);
assert.equal(named.get('trustno1/darner').repo, 'trustno1-coder/VIctory-NVIDIA');
assert.equal(named.get('trustno1-coder/darner').repo, 'trustno1-coder/VIctory-NVIDIA');
assert.equal(repoUrl({ repo: 'a/b' }), 'https://github.com/a/b');
assert.equal(repoUrl({ repo: 'trustno1-coder/VIctory-NVIDIA', forge: 'codefloe.com/TrustNo1/Darner' }), 'https://codefloe.com/TrustNo1/Darner');
assert.equal(repoUrl({ link: 'https://example.com/post' }), 'https://example.com/post');

// Every hand-written claim uses a real step, and any video link is https.
for (const x of JSON.parse(readFileSync(new URL('data/projects.json', import.meta.url))).projects) {
  assert.ok(x.claimed == null || REACH.includes(x.claimed), `${x.repo}: unknown claimed "${x.claimed}"`);
  assert.ok(!x.proof || /^https:\/\//.test(x.proof), `${x.repo}: proof link isn't https`);
  assert.ok(x.gpu == null || gpuKey(x.gpu) === x.gpu, `${x.repo}: write gpu the way gpuKey gives it`);
  // A private build has no repo, so its row links the author's public post instead.
  assert.ok(x.repo ? !x.link : /^https:\/\//.test(x.link), `${x.repo ?? x.name}: give a repo, or an https link and no repo`);
  // A project on a Forgejo host keeps its repo, the name its reports and runs go by.
  assert.ok(x.forge == null || (x.repo && /^[\w-]+(\.[\w-]+)+\/[\w.-]+\/[\w.-]+$/.test(x.forge)), `${x.repo ?? x.name}: forge is "host/owner/name", beside a repo`);
  assert.ok(x.aka == null || (x.aka.length && x.aka.every(a => /^[\w.-]+\/[\w.-]+$/.test(a))), `${x.repo ?? x.name}: aka lists "owner/name" paths`);
  // A PortWatch Lab build id, as /api/lab/builds gives it, for a build the Lab lists without a repo.
  assert.ok(x.lab == null || (x.repo && /^[a-z0-9-]+$/.test(x.lab)), `${x.repo ?? x.name}: lab is a Lab build id, beside a repo`);
}
for (const k of Object.keys(POWER)) assert.equal(gpuKey(k), k, `POWER key ${k}`);

// One name per card, from WebGL renderer strings and from how people type it.
assert.equal(gpuKey('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'RTX 4070');
assert.equal(gpuKey('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'RTX 4070 Laptop');
assert.equal(gpuKey('ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'RX 7900 XTX');
assert.equal(gpuKey('ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11)'), 'Arc A770');
assert.equal(gpuKey('ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E92) Direct3D11)'), null);
assert.equal(gpuKey('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'), null);
assert.equal(gpuKey('rtx 4070ti super, driver 610.88'), 'RTX 4070 Ti Super');
assert.equal(gpuKey('RTX 4070 SUPER 12 GB'), 'RTX 4070 Super');
assert.equal(gpuKey('RTX 4070S'), 'RTX 4070 Super');
assert.equal(gpuKey('RTX 5070 TI 16GB'), 'RTX 5070 Ti');
assert.equal(gpuKey('rx 6700xt'), 'RX 6700 XT');

// The scout reads an issue form; RAM never comes from VRAM, and "FPS" counts in capitals too.
const issue = parseReport({
  html_url: 'https://github.com/o/r/issues/1', title: 'Low FPS', created_at: '2026-11-30T10:00:00Z', user: { login: 'me' },
  body: '### Results\n\nAbout 14 FPS in the city.\n\n### GPU and driver\n\nRTX 3060 12 GB VRAM, 616.56\n\n### CPU, RAM and Windows version\n\nRyzen 5 5600, 16GB DDR4, Windows 11\n\n### VIctory release or commit\n\nv2026.11.30.01 (c71899d9)',
});
assert.deepEqual(issue, { url: 'https://github.com/o/r/issues/1', by: 'me', title: 'Low FPS', port: 'o/r', gpu: 'RTX 3060', cpu: 'Ryzen 5 5600', ram: 16, fps: 14, build: 'v2026.11.30.01', date: '2026-11-30', standard: false });
// CPUs are written the way PortWatch Lab writes them; a generation alone names no CPU.
for (const [s, want] of [['AMD Ryzen 7 5800x3d (8C/16T)', 'Ryzen 7 5800X3D'], ['Intel(R) Core(TM) i9-10900F CPU @ 2.80GHz', 'Core i9-10900F'],
  ['i7 14700KF, 64 GB', 'Core i7-14700KF'], ['Core Ultra 9 275HX, RTX 5080 Laptop', 'Core Ultra 9 275HX'], ['Ryzen AI 9 HX 370', 'Ryzen AI 9 HX 370'],
  ['Ryzen 9 270 with Radeon 780M', 'Ryzen 9 270'], ['I5 10th gen and 16gb of ram', null], ['Xeon E5-2680 v4', null], [undefined, null]]) assert.equal(cpuKey(s), want, s);
assert.equal(parseReport({ html_url: 'u', title: 't', created_at: '2026-11-30', body: 'RTX 2080 with 8 GB VRAM, RAM: **16 GB**, 19 fps' }).ram, 16);
assert.equal(parseReport({ html_url: 'u', title: 't', created_at: '2026-11-30', body: 'RTX 2080 8 GB VRAM, 19 fps' }).ram, null);

// A run from our form (.github/ISSUE_TEMPLATE/run.yml) names its port, and counts for the ranking only with the test box ticked and a screenshot.
const form = (tick = 'x', shot = '![shot](https://example.com/a.png)') => `### Port repo

https://github.com/readmet3xt-lab/foxhound

### GPU and driver

RTX 5070, 616.56

### Average fps in the game world

17.4

### Test settings

- [${tick}] I followed the test above.

### Screenshot with an fps overlay

${shot}

### CPU

Intel Core i5-13600K

### RAM

32 GB

### RAM type

DDR5

### Operating system

Windows 11

### Port build or commit

c71899d9`;
const siteRun = (body, url = 'https://github.com/PytechNo/doesitrunyet/issues/7') => parseReport({ html_url: url, title: 'Run: foxhound', created_at: '2026-12-01T10:00:00Z', user: { login: 'me' }, body });
assert.deepEqual(siteRun(form()), { url: 'https://github.com/PytechNo/doesitrunyet/issues/7', by: 'me', title: 'Run: foxhound', port: 'readmet3xt-lab/foxhound', gpu: 'RTX 5070', cpu: 'Core i5-13600K', ram: 32, fps: 17.4, build: 'c71899d9', date: '2026-12-01', standard: true });
assert.equal(siteRun(form(' ')).standard, false); // box unticked by editing the issue
assert.equal(siteRun(form('x', '_No response_')).standard, false); // no screenshot: "Can my PC run it?" only
assert.equal(siteRun(form(), 'https://github.com/readmet3xt-lab/foxhound/issues/3').standard, false); // a port's own issues are free settings
assert.equal(siteRun(form(), 'https://github.com/readmet3xt-lab/foxhound/issues/3').port, 'readmet3xt-lab/foxhound');

// The site's run form: the worker files a run as an issue that the scout reads like one from run.yml.
const fd = o => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const ports = [{ repo: 'readmet3xt-lab/foxhound', name: 'foxhound' }, { link: 'https://example.com/post', name: 'Private' }];
const good = { port: 'readmet3xt-lab/foxhound', gpu: 'NVIDIA GeForce RTX 5070', fps: '17.4', test: 'on', screenshot: 'https://i.imgur.com/a.png', name: 'Sam @octocat', cpu: 'Ryzen 5 5600', ram: '16 GB', ramtype: 'DDR4', os: 'Windows 11' };
const filed = runIssue(fd(good), ports);
assert.match(filed.body, /### RAM\n\n16 GB\n\n### RAM type\n\nDDR4\n/); // run.yml's headings, RAM first so the scout reads the size
assert.match(runIssue(fd({ ...good, ramtype: 'DDR9 <b>' }), ports).body, /### RAM type\n\n_No response_/);
assert.equal(filed.title, 'Run: foxhound on RTX 5070');
assert.deepEqual(filed.labels, ['run']);
assert.deepEqual(siteRun(filed.body), { url: 'https://github.com/PytechNo/doesitrunyet/issues/7', by: 'Sam @\u200boctocat', title: 'Run: foxhound', port: 'readmet3xt-lab/foxhound', gpu: 'RTX 5070', cpu: 'Ryzen 5 5600', ram: 16, fps: 17.4, build: null, date: '2026-12-01', standard: true });
assert.equal(siteRun(runIssue(fd({ ...good, screenshot: '' }), ports).body).standard, false);
// A field can't smuggle in a heading the scout reads first.
assert.equal(siteRun(runIssue(fd({ ...good, gpu: 'RTX 5070\n\n### Average fps in the game world\n\n99' }), ports).body).fps, 17.4);
for (const [bad, why] of [[{ port: 'some/other' }, /port/], [{ port: '' }, /port/], [{ gpu: 'my laptop' }, /graphics card/], [{ fps: 'lots' }, /fps/], [{ fps: '900' }, /fps/],
  [{ test: '' }, /Tick/], [{ screenshot: 'javascript:alert(1)' }, /https/]]) assert.match(runIssue(fd({ ...good, ...bad }), ports).error, why);

const realFetch = globalThis.fetch, calls = [];
globalThis.fetch = async (url, init) => {
  calls.push([String(url), init]);
  return String(url).endsWith('/data/projects.json') ? Response.json({ projects: ports }) : Response.json({ html_url: 'https://github.com/PytechNo/doesitrunyet/issues/9' }, { status: 201 });
};
const post = (body, env = { GITHUB_TOKEN: 't' }) => worker.fetch(new Request('https://api.doesitrunyet.com/run', { method: 'POST', body: fd(body) }), env);
let res = await post(good);
assert.equal(res.status, 201);
assert.deepEqual(await res.json(), { url: 'https://github.com/PytechNo/doesitrunyet/issues/9' });
assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://doesitrunyet.com');
assert.equal(calls[1][0], 'https://api.github.com/repos/PytechNo/doesitrunyet/issues');
assert.equal(calls[1][1].headers.Authorization, 'Bearer t');
assert.equal((await post({ ...good, website: 'http://spam.example' })).status, 201); // a bot gets a success...
assert.equal(calls.length, 2); // ...and nothing is filed
assert.equal((await post({ ...good, fps: 'lots' })).status, 400);
assert.equal(calls.length, 3); // checked against projects.json, never sent to GitHub
assert.equal((await post(good, { GITHUB_TOKEN: 't', LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
assert.equal((await worker.fetch(new Request('https://api.doesitrunyet.com/run'), {})).status, 405);
globalThis.fetch = realFetch;
assert.equal(siteRun(form('XXXX', '\n\n### Notes\n\n60 fps in menus')).fps, 17.4); // the fps field wins over numbers in notes
assert.equal(siteRun(form().replace('https://github.com/readmet3xt-lab/foxhound', 'foxhound')).port, null); // not owner/name
assert.equal(siteRun(form().replace('https://github.com/readmet3xt-lab/foxhound', 'https://codeberg.org/TrustNo1-Coder/Darner')).port, 'TrustNo1-Coder/Darner'); // byName finds its project
assert.equal(siteRun(form().replace('https://github.com/readmet3xt-lab/foxhound', 'https://codefloe.com/TrustNo1/Darner/releases')).port, 'TrustNo1/Darner');

// Your PC's answer: the median of reports for the same card, from three reports up, on the board's fps steps.
const r = (gpu, fps, ram = 32) => ({ gpu, fps, ram, date: '2026-11-30', url: 'u' });
const rs = [r('RTX 3060', 12), r('RTX 3060', 14), r('RTX 3060', 30), r('RTX 3060', 16), r('RTX 3060 Laptop', 40), r('RX 7800 XT', 16)];
assert.equal(pcVerdict(rs, 'NVIDIA GeForce RTX 3060', 32).median, 15);
assert.equal(pcVerdict(rs, 'RTX 3060', 32).level, 3);
assert.equal(pcVerdict(rs, 'RTX 3060', 32).early, false);
assert.equal(pcVerdict(rs, 'RTX 3060 Laptop GPU', 32).level, 5); // one report answers, flagged early
assert.equal(pcVerdict(rs, 'RTX 3060 Laptop GPU', 32).early, true);
assert.equal(pcVerdict(rs, 'RTX 4090', 32).level, null); // no report, no answer
assert.equal(pcVerdict(rs, 'RTX 3060', 16).lowRam, true);
assert.equal(pcVerdict(rs, 'RTX 3060', 0).lowRam, false); // RAM not picked
assert.equal(pcVerdict(rs, 'RX 7800 XT', 32).rtx, false);
assert.equal(pcVerdict(rs, 'Intel UHD 630', 32).key, null);
// With too few of our reports, the port's PortWatch Lab median answers; ours win once there are enough.
const labRs = { 'RTX 3060': { n: 36, fps: 8.9 }, 'RTX 3060 Laptop': { n: 30, fps: 26 }, 'RX 7800 XT': { n: 2, fps: 20 } };
assert.equal(pcVerdict(rs, 'RTX 3060 Laptop', 32, labRs).level, 4);
assert.equal(pcVerdict(rs, 'RTX 3060', 32, labRs).level, 3); // our 4 reports beat the Lab's 8.9 fps
assert.equal(pcVerdict(rs, 'RTX 3060 Laptop', 32, labRs).from, 'lab'); // 30 Lab tests beat our 1 report
assert.deepEqual((({ from, fps, runs, early }) => ({ from, fps, runs, early }))(pcVerdict(rs, 'RX 7800 XT', 32, labRs)),
  { from: 'lab', fps: 20, runs: 2, early: true }); // under 3 on both sides: the side with more runs answers early
assert.equal(pcVerdict([], 'Intel UHD 630', 32, labRs).lab, null);

// Every approved report names a tracked port, a card the page can match, a frame rate and a GitHub issue.
const reports = JSON.parse(readFileSync(new URL('data/reports.json', import.meta.url)));
const tracked = new Set(JSON.parse(readFileSync(new URL('data/projects.json', import.meta.url))).projects.map(x => x.repo));
const urls = new Set();
for (const x of reports.reports) {
  assert.ok(tracked.has(x.port), `${x.url}: port "${x.port}" isn't a repo in projects.json`);
  // Only our own form asks for the fixed test, so only its runs can be standard.
  assert.ok(!x.standard || x.url.startsWith('https://github.com/PytechNo/doesitrunyet/issues/'), `${x.url}: standard runs come from our run form`);
  assert.equal(gpuKey(x.gpu), x.gpu, `${x.url}: write the card as gpuKey gives it`);
  assert.ok(x.cpu === null || cpuKey(x.cpu) === x.cpu, `${x.url}: write the CPU as cpuKey gives it, or null`);
  assert.ok(x.fps > 0 && x.fps < 200, `${x.url}: fps ${x.fps}`);
  assert.ok(x.ram == null || x.ram >= 4, `${x.url}: ram ${x.ram}`);
  assert.match(x.url, /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/);
  assert.match(x.date, /^\d{4}-\d\d-\d\d$/);
  assert.ok(!urls.has(x.url), `${x.url}: listed twice`);
  urls.add(x.url);
}
for (const u of reports.ignore) assert.ok(!urls.has(u), `${u}: both approved and ignored`);

// PortWatch Lab: card names become gpuKey names, memory variants merge by report count, junk is dropped.
assert.deepEqual(labCards([
  { card: 'RTX 3060 12GB', n: 6, median: 8 }, { card: 'RTX 3060 8GB', n: 2, median: 4 },
  { card: 'RX 9060 XT 16GB', n: 5, median: 17 }, { card: 'Some iGPU', n: 9, median: 5 },
  { card: 'RTX 4060', n: 0, median: 12 }, { card: 'RTX 4070', n: 3, median: '<b>' },
]), { 'RTX 3060': { n: 8, fps: 7 }, 'RX 9060 XT': { n: 5, fps: 17 } });
// The Lab's last 15 runs pile up across scouts: a run seen before isn't added again, extra fields are dropped, newest first.
const labRow = (at, cpu) => ({ at, gpu: 'RTX 5070', cpu, rt: 'off', reached: 'playable', fps: 16, low: 5 });
const kept = addRuns([], [labRow(1, 'Ryzen 5 5600'), labRow(2, 'Core i5-13600K')]);
assert.deepEqual(addRuns(kept, [{ ...labRow(3, 'Ryzen 7 7700X'), user: 'x' }, labRow(2, 'Core i5-13600K'), { at: 'soon' }]), [labRow(3, 'Ryzen 7 7700X'), labRow(2, 'Core i5-13600K'), labRow(1, 'Ryzen 5 5600')]);
assert.deepEqual(addRuns(kept, undefined), kept); // a build with no recent list
// A Lab build is a tracked project by its repo, any of its names, or its Lab id when the Lab gives no repo; only builds in testing.
const labTracked = byName([{ repo: 'a/x' }, { repo: 'trustno1-coder/VIctory-NVIDIA', forge: 'codefloe.com/TrustNo1/Darner', lab: 'darner' }]);
assert.equal(labProject({ id: 'x', repo: 'A/X', status: 'testing' }, labTracked)?.repo, 'a/x');
assert.equal(labProject({ id: 'darner', repo: null, status: 'testing' }, labTracked)?.repo, 'trustno1-coder/VIctory-NVIDIA');
assert.equal(labProject({ id: 'darner-2', repo: 'TrustNo1/Darner', status: 'testing' }, labTracked)?.repo, 'trustno1-coder/VIctory-NVIDIA');
assert.equal(labProject({ id: 'cnf', repo: 'git.larpcity.xyz/A/X', status: 'testing' }, labTracked)?.repo, 'a/x');
assert.equal(labProject({ id: 'x', repo: 'a/x', status: 'nominated' }, labTracked), undefined);
assert.equal(labProject({ id: 'whiplash-amd', repo: null, status: 'testing' }, labTracked), undefined); // torrent-only: never shown
// A Lab build in testing that no project is, live or not, by any name, and that isn't ignored or already a candidate, becomes one.
assert.deepEqual(labCandidates([
  { id: 'larp', name: 'CNF', repo: 'New/Larp', status: 'testing' }, { id: 'x', repo: 'a/x', status: 'testing' },
  { id: 'darner-2', repo: 'TrustNo1/Darner', status: 'testing' }, { id: 'whiplash-amd', repo: null, status: 'testing' },
  { id: 'n', repo: 'n/n', status: 'nominated' }, { id: 'i', repo: 'I/Ignored', status: 'testing' },
], labTracked, new Set(['i/ignored'])), [{ repo: 'New/Larp', name: 'CNF', lab: 'larp' }]);
// The scores file, keyed by Lab id: ray tracing on only (the Lab dropped "off" on 16 December), tracked builds in testing
// only, junk numbers dropped.
assert.deepEqual(labEstimates({
  x: { repo: 'A/X', status: 'testing', modes: { off: { fps: 26.7, reports: 352 }, on: { fps: 23, reports: 400 } } },
  darner: { repo: null, status: 'testing', modes: { on: { fps: 20, reports: 9 } } },
  other: { repo: 'o/o', status: 'testing', modes: { on: { fps: 30, reports: 9 } } },
  bad: { repo: 'a/x', status: 'testing', modes: { on: { fps: '<b>', reports: 9 } } },
  old: { repo: 'trustno1-coder/VIctory-NVIDIA', status: 'testing', modes: { off: { fps: 20, reports: 9 } } },
  gone: null,
}, labTracked), [{ repo: 'a/x', n: 400, fps: 23 }, { repo: 'trustno1-coder/VIctory-NVIDIA', n: 9, fps: 20 }]);
// PortWatch's race counts a build from 25 testers, once every part of a Playable build's score is measured and its reports
// aren't under review for coming from new accounts.
const raceBuild = (testers, extra = {}) => ({ repo: 'A/X', status: 'testing', rt: 'on', testers: 999, modes: { on: {
  testers, reports: testers, fps: 23.3, score: 80, burst: false, lab: { score: 86.5, playable: true }, gta: { fps: 23.3, render: 0.7, vramGb: 9 }, need: {}, ...extra,
} } });
assert.deepEqual(labRace(raceBuild(25)), { score: 86.5, testers: 25, counts: true });
assert.equal(labRace(raceBuild(24)).counts, false); // too few testers
assert.equal(labRace(raceBuild(40, { burst: true })).counts, false); // under review
assert.equal(labRace(raceBuild(40, { gta: { fps: 23, render: 0.7 } })).counts, false); // memory not measured yet
assert.equal(labRace(raceBuild(40, { gta: { fps: 23, render: 0.7 }, need: { memory: 0 } })).counts, true); // nothing left to measure
assert.deepEqual(labRace(raceBuild(30, { lab: { score: 18, playable: false }, gta: {} })), { score: 18, testers: 30, counts: true }); // parts only count once Playable
assert.equal(labRace({ status: 'testing', modes: {} }), null);
// A counted build keeps its race fields, even before the Lab has a frame rate for it; an uncounted one with no frame rate is left out.
assert.deepEqual(labEstimates({ x: raceBuild(30) }, labTracked), [{ repo: 'a/x', n: 30, fps: 23.3, score: 86.5, testers: 30, counts: true }]);
assert.deepEqual(labEstimates({ x: raceBuild(30, { fps: null, reports: 0, lab: { score: 18, playable: false }, gta: {} }) }, labTracked),
  [{ repo: 'a/x', n: 0, fps: null, score: 18, testers: 30, counts: true }]);
assert.deepEqual(labEstimates({ x: raceBuild(3, { fps: null, gta: {} }) }, labTracked), []);
const lab = { ports: [
  { repo: 'a/slow', name: 'Slow', total: 80, cards: { 'RTX 5070': { n: 31, fps: 15 } } },
  { repo: 'b/fast', name: 'Fast', cards: { 'RTX 5070': { n: 18, fps: 18 }, 'RTX 4060': { n: 2, fps: 12 } } },
] };
// The port list for a card: ports tested on it at least once, here or at the Lab, most tested first.
const projs = [{ repo: 'a/slow' }, { repo: 'b/fast' }, { repo: 'c/none' }], one = [{ port: 'a/slow', gpu: 'RTX 4060', fps: 9 }];
assert.deepEqual(portsOn('RTX 4060', one, lab, projs).map(p => p.repo), ['b/fast', 'a/slow']); // 2 Lab tests beat 1 report
assert.deepEqual(portsOn('RTX 5070', one, lab, projs).map(p => p.repo), ['a/slow', 'b/fast']);
assert.deepEqual(portsOn('GTX 1050 Ti', one, lab, projs), []);
assert.deepEqual(portsOn(null, one, undefined, projs).map(p => p.repo), ['a/slow']); // no card, no Lab data yet
const status = JSON.parse(readFileSync(new URL('data/status.json', import.meta.url)));
for (const p of status.lab?.ports ?? []) for (const k of Object.keys(p.cards)) assert.equal(gpuKey(k), k, `${p.repo}: lab card ${k}`);

// Card pages: every port measured on one card, fixed-test medians first, fastest first; dead ports and thin rows drop out.
assert.equal(cardSlug('RTX 4070 Ti Super Laptop'), 'rtx-4070-ti-super-laptop');
const cardProjects = [{ repo: 'a/slow', name: 'Slow' }, { repo: 'b/fast', name: 'Fast' }, { repo: 'c/own', name: 'Own <b>' }, { repo: 'd/dead', name: 'Dead' }];
const cardStatus = { repos: { 'd/dead': { state: 'dmca' } }, lab: { ports: [...lab.ports, { repo: 'd/dead', cards: { 'RTX 5070': { n: 9, fps: 40 } } }] } };
const own = fps => ({ port: 'c/own', gpu: 'RTX 5070', fps, url: 'https://github.com/c/own/issues/1' });
const cardReports = [own(25), own(26), own(27), { ...own(99), port: 'b/fast' }];
const rows = cardRows('RTX 5070', cardReports, cardStatus, cardProjects);
assert.deepEqual(rows.map(x => [x.repo, x.source, x.fixed]), [['b/fast', 'lab', true], ['a/slow', 'lab', true], ['c/own', 'ours', false]]);
assert.equal(rows[2].fps, 26);
assert.deepEqual(cardRows('RTX 4060', cardReports, cardStatus, cardProjects), []); // 2 Lab tests and no reports
const cards = cardPages(cardReports, cardStatus, cardProjects);
assert.deepEqual(cards.map(x => [x.key, x.rows.length, x.runs]), [['RTX 4060', 0, 2], ['RTX 5070', 3, 53]]); // every run counts, the dead port's 9 don't
const thin = cardPage(cards[0], cards, '2026-11-30T19:54:18Z');
assert.match(thin, /<p class="verdict">Too early<\/p>/);
assert.match(thin, /<meta name="robots" content="noindex">/);
assert.match(thin, /median of 2 tests at PortWatch Lab/);
assert.match(cardPage({ ...cards[0], all: [{ ...rows[2], n: 1 }], runs: 1 }, cards, '2026-11-30T19:54:18Z'), /Only 1 run so far.*1 report here/s);
const page = cardPage({ key: 'RTX 5070', rows }, [{ key: 'RTX 5070' }, { key: 'RX 7800 XT' }], '2026-11-30T19:54:18Z');
assert.match(page, /<link rel="canonical" href="https:\/\/doesitrunyet\.com\/gpu\/rtx-5070\/">/);
assert.match(page, /Can an RTX 5070 run GTA VI on PC\?/);
assert.match(page, /<p class="verdict">Sort of<\/p>/); // Fast's 18 fps leads; c/own's 26 is at its testers' own settings
assert.match(page, /href="\.\.\/rx-7800-xt\/" data-find="AMD Radeon RX 7800 XT"/);
assert.match(page, /<input type="search" id="gpu-search"[^]*<p class="card-list">/); // the search box sits above the other cards
assert.match(page, /median of 31 tests at PortWatch Lab, another site \(80 there in all\)/);
assert.ok(!page.includes('Own <b>') && page.includes('Own &#60;b&#62;'), 'port names are escaped');
assert.match(page, /<a href="https:\/\/github\.com\/b\/fast" data-umami-event="card-port"/);
const onCodeberg = cardRows('RTX 5070', cardReports, cardStatus, [{ ...cardProjects[2], forge: 'codeberg.org/o/own' }]); // its row links Codeberg, its reports stay
assert.deepEqual(onCodeberg.map(x => [x.repo, x.n, x.url]), [['c/own', 3, 'https://codeberg.org/o/own']]);
assert.match(cardPage({ key: 'RTX 5070', rows: onCodeberg }, [], '2026-11-30T19:54:18Z'), /<a href="https:\/\/codeberg\.org\/o\/own" data-umami-event="card-port"/);
assert.ok(!page.includes('noindex'));
assert.match(sitemap(cards), /<loc>https:\/\/doesitrunyet\.com\/gpu\/rtx-5070\/<\/loc>/);
assert.ok(!sitemap(cards).includes('rtx-4060'), 'thin pages stay out of the sitemap');
const list = cardIndex(cards, '2026-11-30T19:54:18Z');
assert.match(list, /<link rel="canonical" href="https:\/\/doesitrunyet\.com\/gpu\/">/);
assert.match(list, /<li data-find="NVIDIA GeForce RTX 5070"><a class="gpu-tile" href="rtx-5070\/" data-verdict="sortof"[^]*<strong>53<\/strong> runs[^]*href="rtx-4060\/"[^]*<strong>2<\/strong> runs[^]*Too early/); // most runs first
assert.match(list, /4 reports here and 51 tests at PortWatch Lab/);
assert.match(list, /href="\.\.\/assets\/style\.css"/);
assert.match(list, /<input type="search" id="gpu-search"[^]*<ul class="gpu-grid">/); // the search box sits above the tiles
assert.match(readFileSync(new URL('index.html', import.meta.url), 'utf8'), /href="gpu\/"/); // the home page links the list, not only the sitemap

console.log('ok');
