import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REACH, wanted, verdict, byProgress } from './assets/board.js';
import { looksLikeSpam } from './scripts/scout.mjs';

const p = (repo, claimed, fps, extra) => ({ repo, claimed, fps, ...extra });

// The wanted level: how far the README says it gets, then how fast.
assert.equal(wanted(p('a', null)), 0);
assert.equal(wanted(p('a', 'menu', '30 fps in menus')), 1);
assert.equal(wanted(p('a', 'ingame', 'About 1 fps in the world')), 2);
assert.equal(wanted(p('a', 'ingame', '16–17 fps standing')), 3);
assert.equal(wanted(p('a', 'ingame', '26-30 fps rendered')), 4);
assert.equal(wanted(p('a', 'ingame', '33 fps at 1440p')), 4); // fast, but no mission finished
assert.equal(wanted(p('a', 'mission', 'About 10 fps in the first mission')), 2);
assert.equal(wanted(p('a', 'mission', '30 fps')), 5);

assert.equal(verdict([p('a', 'ingame', '5 fps')]).word, 'Barely');
assert.equal(verdict([p('a', 'ingame', '26 fps'), p('b', 'mission', '2 fps')]).word, 'Almost');
assert.equal(verdict([p('a', 'mission', '31 fps')]).word, 'Yes');
// A taken-down repo can't carry the verdict.
assert.equal(verdict([p('a', 'mission', '31 fps', { state: 'dmca' })]).word, 'Not yet');

// Gone repos sink; the wanted level beats GitHub stars; a tie goes to GitHub stars, not fps.
const order = [
  p('popular-slow', 'ingame', '1 fps', { stars: 14000 }),
  p('gone', 'mission', '30 fps', { state: 'gone' }),
  p('fast-few-stars', 'ingame', '33 fps', { stars: 54 }),
  p('fast-many-stars', 'ingame', '26 fps', { stars: 10651 }),
].sort(byProgress).map(x => x.repo);
assert.deepEqual(order, ['fast-many-stars', 'fast-few-stars', 'popular-slow', 'gone']);

assert.ok(looksLikeSpam({ full_name: 'x/GTA6-NVIDIA-PC-STABLE' }));
assert.ok(looksLikeSpam({ full_name: 'x/y', description: 'Free PS5 emulator fork. Play GTA VI on Windows' }));
assert.ok(!looksLikeSpam({ full_name: 'voidopcode/vilocity', description: 'Xbox Series X|S games running natively on Windows.' }));

// Every hand-written claim uses a real step, and any video link is https.
for (const x of JSON.parse(readFileSync(new URL('data/projects.json', import.meta.url))).projects) {
  assert.ok(x.claimed == null || REACH.includes(x.claimed), `${x.repo}: unknown claimed "${x.claimed}"`);
  assert.ok(!x.proof || /^https:\/\//.test(x.proof), `${x.repo}: proof link isn't https`);
}

console.log('ok');
