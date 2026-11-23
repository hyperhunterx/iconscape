import test from 'node:test';
import assert from 'node:assert/strict';
import { stepQuality, INITIAL_QUALITY } from '../themes/deep-space/scene/quality.js';

function run(state, from, to, gap) {
  for (let t = from; t <= to; t += gap) state = stepQuality(state, t, gap);
  return state;
}

test('starts at full resolution', () => {
  assert.equal(INITIAL_QUALITY.quality, 1);
});

test('drops to 75% after 2 s of slow frames', () => {
  const s = run(INITIAL_QUALITY, 0, 2100, 60);
  assert.equal(s.quality, 0.75);
});

test('a short stall does not drop quality', () => {
  let s = run(INITIAL_QUALITY, 0, 1000, 60);
  s = run(s, 1033, 3000, 33);
  assert.equal(s.quality, 1);
});

test('recovers to full resolution after 30 s of smooth frames', () => {
  let s = run(INITIAL_QUALITY, 0, 2100, 60);
  s = run(s, 2133, 2133 + 29000, 33);
  assert.equal(s.quality, 0.75);
  s = run(s, 2133 + 29033, 2133 + 31000, 33);
  assert.equal(s.quality, 1);
});

test('very long gaps (sleep, pause) count as neither slow nor smooth', () => {
  const s = stepQuality(INITIAL_QUALITY, 5000, 4000);
  assert.equal(s.quality, 1);
  assert.equal(s.slowSince, null);
});
