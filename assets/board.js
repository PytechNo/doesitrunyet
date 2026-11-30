// Ranking and verdict logic, shared by the page and the tests. No DOM here.

// How far a project's README says it got. Each step implies the ones before it.
export const REACH = ['boots', 'menu', 'ingame', 'mission'];

// The wanted level: five stars, scored from what the README says.
export const WANTED = [
  { label: 'Boots', means: 'The game starts and draws its first screens.' },
  { label: 'In the world', means: 'You take control of the player in the open world.' },
  { label: 'Playable', means: '15 fps or more in the world.' },
  { label: 'Smooth', means: '25 fps or more in the world.' },
  { label: 'Story mode', means: 'A story mission finished, at 30 fps or more.' },
];

export const alive = p => p.state !== 'gone' && p.state !== 'dmca';

// The first frame rate in the fps text: "16–17 fps standing" gives 16.
// shortcut: reads the first number only, so put the frame rate that matters first in the fps text.
export const fpsOf = p => Number(/(\d+(?:\.\d+)?)(?:[–-]\d+)?\s*fps/i.exec(p.fps ?? '')?.[1] ?? 0);

// The fps half of the wanted level: 15 playable, 25 smooth, 30 for the top star.
const fpsLevel = fps => (fps >= 30 ? 5 : fps >= 25 ? 4 : fps >= 15 ? 3 : 2);

export function wanted(p) {
  const reach = REACH.indexOf(p.claimed);
  if (reach < 2) return reach < 0 ? 0 : 1;
  return Math.min(fpsLevel(fpsOf(p)), reach >= 3 ? 5 : 4); // the top star also needs a mission
}

// Live projects first, then wanted level. Frame rates come from different PCs, so a tie goes to GitHub stars.
export const byProgress = (a, b) =>
  alive(b) - alive(a) ||
  wanted(b) - wanted(a) ||
  (b.stars ?? 0) - (a.stars ?? 0);

export const WORDS = ['Not yet', 'Not yet', 'Barely', 'Sort of', 'Almost', 'Yes'];

// The answer at the top comes from the best live project.
export function verdict(list) {
  const top = list.filter(alive).sort(byProgress)[0] ?? null;
  const level = top ? wanted(top) : 0;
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

// Can my PC run it? The frame rates people with the same card reported for VIctory on NVIDIA.
// Its README asks for an NVIDIA RTX card and 32 GB of RAM; those only add a warning,
// because some people report it running on AMD cards and 16 GB.
export const MIN_RAM = 32;
export const MIN_REPORTS = 3;

export function pcVerdict(reports, gpu, ram) {
  const key = gpuKey(gpu);
  const mine = key ? reports.filter(r => gpuKey(r.gpu) === key).sort((a, b) => a.fps - b.fps) : [];
  const n = mine.length;
  const median = n ? (mine[(n - 1) >> 1].fps + mine[n >> 1].fps) / 2 : null;
  return {
    key, reports: mine, median,
    rtx: !!key?.startsWith('RTX'),
    lowRam: ram > 0 && ram < MIN_RAM,
    level: n >= MIN_REPORTS ? fpsLevel(median) : null,
  };
}
