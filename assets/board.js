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
export const fpsOf = p => Number(/(\d+(?:\.\d+)?)(?:[–-]\d+)?\s*fps/.exec(p.fps ?? '')?.[1] ?? 0);

export function wanted(p) {
  const reach = REACH.indexOf(p.claimed), fps = fpsOf(p);
  if (reach < 2) return reach < 0 ? 0 : 1;
  if (reach >= 3 && fps >= 30) return 5;
  return fps >= 25 ? 4 : fps >= 15 ? 3 : 2;
}

// Live projects first, then wanted level. Frame rates come from different PCs, so a tie goes to GitHub stars.
export const byProgress = (a, b) =>
  alive(b) - alive(a) ||
  wanted(b) - wanted(a) ||
  (b.stars ?? 0) - (a.stars ?? 0);

const WORDS = ['Not yet', 'Not yet', 'Barely', 'Sort of', 'Almost', 'Yes'];

// The answer at the top comes from the best live project.
export function verdict(list) {
  const top = list.filter(alive).sort(byProgress)[0] ?? null;
  const level = top ? wanted(top) : 0;
  return { word: WORDS[level], level, top };
}
