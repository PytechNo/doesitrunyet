// Ranking and verdict logic, shared by the page and the tests. No DOM here.

// The ladder. Each step implies the ones before it.
export const STEPS = [
  { id: 'boots', label: 'Boots', means: 'The game starts and draws its first screens.' },
  { id: 'menu', label: 'Main menu', means: 'It reaches the main menu.' },
  { id: 'ingame', label: 'In the world', means: 'A save loads into the open world.' },
  { id: 'mission', label: 'Mission done', means: 'A story mission is played from start to finish.' },
  { id: 'fps30', label: '30 fps', means: "It holds the console's 30 fps in the open world." },
];

export const level = id => STEPS.findIndex(s => s.id === id); // -1 when not reached

export const alive = p => p.state !== 'gone' && p.state !== 'dmca';

// The first frame rate in the fps text: "16–17 fps standing" gives 16.
// shortcut: hardware differs between projects, so this only breaks ties; add a benchmark field if ranking by speed matters.
export const fpsOf = p => Number(/(\d+(?:\.\d+)?)(?:–\d+)?\s*fps/.exec(p.fps ?? '')?.[1] ?? 0);

// Live projects first, then furthest on video, then furthest claimed, then frame rate, then GitHub stars.
export const byProgress = (a, b) =>
  alive(b) - alive(a) ||
  level(b.proven) - level(a.proven) ||
  level(b.claimed) - level(a.claimed) ||
  fpsOf(b) - fpsOf(a) ||
  (b.stars ?? 0) - (a.stars ?? 0);

// Only video proof moves the verdict. Claims are shown, never counted.
export function verdict(list) {
  const live = list.filter(alive);
  const top = key => live.reduce((best, p) => (level(p[key]) > level(best?.[key]) ? p : best), null);
  const proven = top('proven');
  const claimed = top('claimed');
  const lv = level(proven?.proven);
  const word = lv >= level('fps30') ? 'Yes' : lv >= level('mission') ? 'Sort of' : 'Not yet';
  return { word, proven, claimed };
}
