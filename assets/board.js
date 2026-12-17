// Ranking and verdict logic, shared by the page and the tests. No DOM here.

// How far a project's README says it got. Each step implies the ones before it.
export const REACH = ['boots', 'menu', 'ingame', 'mission'];

// The wanted level: five stars, scored from what the README says, and from testers for the top two.
export const WANTED = [
  { label: 'Boots', means: 'The game starts and draws its first screens.' },
  { label: 'In the world', means: 'You take control of the player in the open world.' },
  { label: 'Playable', means: '15 fps or more in the world.' },
  { label: 'Smooth', means: '25 fps or more in the world, measured by testers.' },
  { label: 'Story mode', means: 'A story mission finished, and 30 fps or more measured by testers.' },
];

export const alive = p => p.state !== 'gone' && p.state !== 'dmca';

// Where a project lives: its author's post for a private build, the Forgejo host it moved to (projects.json "forge",
// like codefloe.com/TrustNo1/Darner), else GitHub. repo stays its name in reports, runs and status.json either way.
export const repoUrl = p => p.link ?? (p.forge ? `https://${p.forge}` : `https://github.com/${p.repo}`);

// The first frame rate in the fps text: "16–17 fps standing" gives 16, "19.7–21.6 fps" 19.7.
// shortcut: reads the first number only, so put the frame rate that matters first in the fps text.
export const fpsOf = p => Number(/(\d+(?:\.\d+)?)(?:[–-]\d+(?:\.\d+)?)?\s*fps/i.exec(p.fps ?? '')?.[1] ?? 0);

// The fps half of the wanted level: 15 playable, 25 smooth, 30 for the top star.
export const fpsLevel = fps => (fps >= 30 ? 5 : fps >= 25 ? 4 : fps >= 15 ? 3 : 2);

// The cards the board measures ports on: PortWatch Lab's most-tested NVIDIA and AMD cards. Our "Submit a run" form and the Lab
// use the same fixed test (1440p upscaled to 4K, no frame generation), so one card's medians compare across ports. Since
// 16 December the Lab's testers play with ray tracing on and ours with it off, so the Lab's medians run a little low.
// shortcut: an RX 9070 XT is faster than an RTX 5070, so ports measured on it reach a star a little sooner;
// scale by POWER if that ever decides a star.
export const REF_CARDS = ['RTX 5070', 'RX 9070 XT'];

// A port's measured frame rate on a REF_CARDS card, once enough testers ran it there: the median of our own fixed-test runs
// (reports.json, standard: true) on any of them, else PortWatch Lab's median (status.json → lab). The first card in REF_CARDS wins.
// Else PortWatch's own estimate for its reference PC (estimates: status.json → labEstimates), slower than either test card, so
// it errs low. card and source say where and whose it is.
export const EST_PC = 'RTX 4070-class PC';
export function measuredFps(reports, lab, repo, estimates) {
  const runs = (reports ?? []).filter(r => r.standard && r.port === repo), l = lab?.ports?.find(p => p.repo === repo);
  for (const card of REF_CARDS) {
    const ours = pcVerdict(runs, card);
    if (ours.reports.length >= MIN_REPORTS) return { n: ours.reports.length, fps: ours.median, card, source: 'ours' };
  }
  for (const card of REF_CARDS) {
    const c = l?.cards[card];
    if (c?.n >= MIN_REPORTS) return { ...c, total: l.total, card, source: 'lab' };
  }
  const e = estimates?.ports?.find(p => p.repo === repo);
  return e?.n >= MIN_REPORTS && e.fps > 0 ? { n: e.n, fps: e.fps, card: EST_PC, source: 'estimate' } : null;
}

// Where a port stands in PortWatch's race, the order its homepage ranks builds in (status.json → labEstimates, scout.mjs
// labRace): its Lab score (0–100: how far it gets, then frame rate, picture and memory) and testers, once the race counts it.
export function raceOf(estimates, repo) {
  const e = estimates?.ports?.find(p => p.repo === repo && p.counts);
  return e ? { score: e.score, testers: e.testers } : null;
}

// Measured beats claimed: the stars read the testers' frame rate when there is one, else the README's.
export const fpsFor = p => p.measured?.fps ?? fpsOf(p);

export function wanted(p) {
  const reach = REACH.indexOf(p.claimed);
  if (reach < 2) return reach < 0 ? 0 : 1;
  // A README's own frame rate earns up to 3 stars: READMEs run about twice what testers measure on the same card.
  // 4 and 5 need the measured frame rate, and the top star also needs a mission.
  return Math.min(fpsLevel(fpsFor(p)), !p.measured ? 3 : reach >= 3 ? 5 : 4);
}

// Live projects first, then wanted level. Within a level, measured ports go first, fastest first:
// their frame rates come from the test cards at the same settings. README frame rates come from different PCs,
// so the rest go by GitHub stars.
export const byProgress = (a, b) =>
  alive(b) - alive(a) ||
  wanted(b) - wanted(a) ||
  (b.measured?.fps ?? -1) - (a.measured?.fps ?? -1) ||
  (b.stars ?? 0) - (a.stars ?? 0);

// The board follows PortWatch's race: live ports it ranks (p.race, from raceOf) go first in its order, best Lab score first,
// more testers on a tie, as PortWatch breaks them. The rest follow byProgress.
export const byRace = (a, b) =>
  alive(b) - alive(a) ||
  (b.race != null) - (a.race != null) ||
  (b.race?.score ?? 0) - (a.race?.score ?? 0) ||
  (b.race?.testers ?? 0) - (a.race?.testers ?? 0) ||
  byProgress(a, b);

// The board's order: projects.json "pin" (1, 2, ...) places a live project by hand above the race and the rest.
// Only the board uses it; the stars and the answer at the top (verdict) still follow byProgress.
export const byPinned = (a, b) =>
  alive(b) - alive(a) ||
  (b.pin != null) - (a.pin != null) ||
  (a.pin ?? 0) - (b.pin ?? 0) ||
  byRace(a, b);

// How fast each test card is, as a percentage of an RTX 5090: Tom's Hardware GPU Benchmarks Hierarchy,
// "Rasterization GPU Benchmarks Rankings 2026", 1440p Ultra (updated 18 Nov 2026); 8 GB rows where it splits a card.
// https://www.tomshardware.com/reviews/gpu-hierarchy,4388.html. When a project names a new card, add it from that table.
export const POWER = {
  'RTX 5090': 100, 'RTX 4090': 85.7, 'RTX 5080': 76.7, 'RX 7900 XTX': 73.1, 'RTX 3090 Ti': 59.7, 'RTX 5070': 57.6,
  'RTX 4070 Super': 54.5, 'RTX 3080': 49, 'RTX 4070': 46.5, 'RTX 3070 Ti': 40, 'RX 9060 XT': 37.3, 'RTX 4060 Ti': 35.2, 'RTX 3060': 25,
};

// The optimized score: the README's frame rate scaled up to an RTX 5090, so the same fps on a weaker card scores more.
// 22 fps on an RTX 3060 (25 % of a 5090) scores 88. Rough: it ignores resolution, upscaling and the CPU.
export function optimized(p) {
  const power = POWER[p.gpu];
  return power && wanted(p) >= 2 ? Math.round(fpsOf(p) * 100 / power) : null;
}

// Most optimized first; projects without a score follow in stars order.
export const byOptimized = (a, b) =>
  alive(b) - alive(a) ||
  (optimized(b) ?? -1) - (optimized(a) ?? -1) ||
  byProgress(a, b);

export const WORDS = ['Not yet', 'Not yet', 'Barely', 'Sort of', 'Almost', 'Yes'];

// The answer at the top comes from the most stars a live project has; of the projects with that many, it names the first
// in the board's order (byRace), so PortWatch's leader when it's among them.
export function verdict(list) {
  const live = list.filter(alive), level = Math.max(0, ...live.map(wanted));
  const top = live.filter(p => wanted(p) === level).sort(byRace)[0] ?? null;
  return { word: WORDS[level], level, top };
}

// One name per graphics card, from a WebGL renderer string or a report:
// "NVIDIA GeForce RTX 4070 Ti SUPER Laptop GPU" and "rtx 4070ti super laptop" both give "RTX 4070 Ti Super Laptop".
const GPU = /\b(RTX|GTX|RX|Arc)\s*([AB]?\d{3,4})\s*(Ti|XTX|XT|GRE|S(?![a-z]))?\s*(Super)?/i;
const SUFFIX = { ti: 'Ti', xtx: 'XTX', xt: 'XT', gre: 'GRE', s: 'Super', super: 'Super' };
export function gpuKey(s) {
  const text = String(s ?? '').replace(/\((?:TM|R)\)/gi, '');
  const m = GPU.exec(text);
  if (!m) return null;
  const brand = m[1].toUpperCase() === 'ARC' ? 'Arc' : m[1].toUpperCase();
  const suffix = [m[3], m[4]].filter(Boolean).map(x => SUFFIX[x.toLowerCase()]);
  // A laptop card is much slower than the desktop card with the same number.
  return [brand, m[2].toUpperCase(), ...suffix, /laptop|mobile|max-q/i.test(text) && 'Laptop'].filter(Boolean).join(' ');
}

// Can my PC run it? The frame rates people with the same card reported for one port (the page filters by port).
// VIctory on NVIDIA's README asks for an NVIDIA RTX card and 32 GB of RAM; those only add a warning,
// because some people report it running on AMD cards and 16 GB.
export const MIN_RAM = 32;
export const MIN_REPORTS = 3;

// labCards is the port's PortWatch Lab cards (status.json → lab): with too few of our reports, its median answers instead.
// Under MIN_REPORTS on both sides, the side with more runs still answers, flagged early: one run gives a different word
// than its setup's median about 1 time in 3 (lab-runs.json and reports.json, 2 Dec 2026), so the page says so.
export function pcVerdict(reports, gpu, ram, labCards) {
  const key = gpuKey(gpu);
  const mine = key ? reports.filter(r => gpuKey(r.gpu) === key).sort((a, b) => a.fps - b.fps) : [];
  const n = mine.length;
  const median = n ? (mine[(n - 1) >> 1].fps + mine[n >> 1].fps) / 2 : null;
  const lab = (key && labCards?.[key]) || null, labN = lab?.n ?? 0;
  const from = n >= MIN_REPORTS ? 'ours' : labN >= MIN_REPORTS ? 'lab' : n || labN ? (n >= labN ? 'ours' : 'lab') : null;
  const fps = from === 'ours' ? median : from === 'lab' ? lab.fps : null, runs = from === 'ours' ? n : labN;
  return {
    key, reports: mine, median, lab, from, fps, runs,
    early: !!from && runs < MIN_REPORTS,
    rtx: !!key?.startsWith('RTX'),
    lowRam: ram > 0 && ram < MIN_RAM,
    level: from ? fpsLevel(fps) : null,
  };
}

// Can my PC run it? picks the card first, then a port tested on it at least once, here or at PortWatch Lab, most tested first.
// With no card picked, every port with a test on any card.
export function portsOn(key, reports, lab, projects) {
  const tests = repo => reports.filter(r => r.port === repo && (!key || gpuKey(r.gpu) === key)).length +
    Object.entries(lab?.ports?.find(p => p.repo === repo)?.cards ?? {}).reduce((n, [k, c]) => n + (!key || k === key ? c.n : 0), 0);
  return projects.filter(p => tests(p.repo)).sort((a, b) => tests(b.repo) - tests(a.repo));
}

// A card's name in links: "RTX 4070 Ti Super" → "rtx-4070-ti-super", for #rtx-4070-ti-super and gpu/rtx-4070-ti-super/.
export const cardSlug = key => key.toLowerCase().replace(/ /g, '-');

// Every live port measured on one card, for its card page: our reports' median per port and PortWatch Lab's median,
// each from min runs up (MIN_REPORTS for a verdict, 1 for every run). Fixed-test medians go first, fastest first, since only they compare across ports.
export function cardRows(key, reports, status, projects, min = MIN_REPORTS) {
  return projects.filter(p => alive({ ...status?.repos?.[p.repo] })).flatMap(p => {
    const ours = pcVerdict(reports.filter(r => r.port === p.repo), key);
    const l = status?.lab?.ports?.find(l => l.repo === p.repo), lab = l?.cards[key];
    return [
      ours.reports.length >= min && { repo: p.repo, name: p.name, url: repoUrl(p), n: ours.reports.length, fps: ours.median, source: 'ours', fixed: ours.reports.every(r => r.standard), reports: ours.reports },
      lab?.n >= min && { repo: p.repo, name: p.name, url: repoUrl(p), n: lab.n, fps: lab.fps, total: l.total, source: 'lab', fixed: true },
    ].filter(Boolean);
  }).sort((a, b) => b.fixed - a.fixed || b.fps - a.fps);
}

// The run form on GitHub, with the port and card filled in (issue forms read field ids from the query string).
export const runUrl = (repo, name, gpu) => 'https://github.com/PytechNo/doesitrunyet/issues/new?' +
  new URLSearchParams({ template: 'run.yml', title: `Run: ${[name, gpu].filter(Boolean).join(' on ')}`, ...(repo && { port: repo }), ...(gpu && { gpu }) });
