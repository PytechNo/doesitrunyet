import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, verdict, byProgress } from './assets/board.js';
import { looksLikeSpam } from './scripts/scout.mjs';

const p = (repo, claimed, proven, extra) => ({ repo, claimed, proven, ...extra });

// Claims never move the verdict; only video proof does.
assert.equal(verdict([p('a', 'fps30'), p('b', 'ingame', 'ingame')]).word, 'Not yet');
assert.equal(verdict([p('a', 'mission', 'mission')]).word, 'Sort of');
assert.equal(verdict([p('a', 'fps30', 'fps30')]).word, 'Yes');
// A taken-down repo can't carry the verdict.
assert.equal(verdict([p('a', 'fps30', 'fps30', { state: 'dmca' })]).word, 'Not yet');

// Gone repos sink; proof beats claims; claims beat stars.
const order = [p('stars', null, null, { stars: 999 }), p('gone', 'fps30', 'fps30', { state: 'gone' }), p('claim', 'menu'), p('proof', 'boots', 'boots')]
  .sort(byProgress).map(x => x.repo);
assert.deepEqual(order, ['proof', 'claim', 'stars', 'gone']);

// Same step: the faster port wins, even with fewer GitHub stars.
const tie = [p('slow', 'ingame', null, { fps: 'About 1 fps in the world', stars: 14000 }), p('fast', 'ingame', null, { fps: '26–30 fps rendered', stars: 10 })]
  .sort(byProgress).map(x => x.repo);
assert.deepEqual(tie, ['fast', 'slow']);

assert.ok(looksLikeSpam({ full_name: 'x/GTA6-NVIDIA-PC-STABLE' }));
assert.ok(looksLikeSpam({ full_name: 'x/y', description: 'Free PS5 emulator fork. Play GTA VI on Windows' }));
assert.ok(!looksLikeSpam({ full_name: 'voidopcode/vilocity', description: 'Xbox Series X|S games running natively on Windows.' }));

// Every hand-written claim and proof uses a real step, and proof always has a link.
const ids = new Set(STEPS.map(s => s.id));
for (const x of JSON.parse(readFileSync(new URL('data/projects.json', import.meta.url))).projects) {
  for (const k of ['claimed', 'proven']) assert.ok(x[k] == null || ids.has(x[k]), `${x.repo}: unknown ${k} "${x[k]}"`);
  assert.ok(!x.proven || /^https:\/\//.test(x.proof ?? ''), `${x.repo}: proven without a proof link`);
}

console.log('ok');
