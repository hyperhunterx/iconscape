import test from 'node:test';
import assert from 'node:assert/strict';
import { tweenLayout, easeInOutCubic } from '../themes/deep-space/scene/tween.js';

const body = (id, x, y, r) => ({ id, kind: 'planet', x, y, r, seed: 0.5, icons: [] });
const view = { w: 1000, h: 800 };
const from = { bodies: [body('a', 100, 100, 50), body('gone', 500, 500, 40)], sun: { x: 800, y: 200, r: 30 }, view };
const to = { bodies: [body('a', 200, 150, 60), body('new', 700, 600, 45)], sun: { x: 600, y: 400, r: 30 }, view };
const find = (L, id) => L.bodies.find((b) => b.id === id);

test('ease is symmetric around the middle', () => {
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
});

test('at t=0 the tween shows the old layout', () => {
  const L = tweenLayout(from, to, 0, 0);
  assert.deepEqual([find(L, 'a').x, find(L, 'a').r], [100, 50]);
  assert.equal(find(L, 'gone').r, 40);
  assert.equal(find(L, 'new').r, 0);
  assert.deepEqual([L.sun.x, L.sun.y], [800, 200]);
});

test('at t=1 the tween shows the new layout and removed bodies have shrunk away', () => {
  const L = tweenLayout(from, to, 1, 1);
  assert.deepEqual([find(L, 'a').x, find(L, 'a').y, find(L, 'a').r], [200, 150, 60]);
  assert.equal(find(L, 'new').r, 45);
  assert.equal(find(L, 'gone').r, 0);
  assert.deepEqual([L.sun.x, L.sun.y], [600, 400]);
});

test('body and sun progress independently', () => {
  const L = tweenLayout(from, to, 1, 0);
  assert.equal(find(L, 'a').x, 200);
  assert.equal(L.sun.x, 800);
});
