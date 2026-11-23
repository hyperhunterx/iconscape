import test from 'node:test';
import assert from 'node:assert/strict';
import { steer, MIN_SPEED, MAX_SPEED } from '../themes/deep-space/render/sprites.js';

const speed = (v) => Math.hypot(v.vx, v.vy);

test('a mover heading into an icon is pushed back', () => {
  const p = { x: 0, y: 27, vx: 100, vy: 0 };
  const v = steer(p, [], [{ x: 30, y: 0, w: 75, h: 54 }], 0.1);
  assert.ok(v.vx < 100, `vx ${v.vx}`);
});

test('a mover passing beside an icon is nudged away from it', () => {
  const p = { x: 50, y: 70, vx: 100, vy: 0 };
  const v = steer(p, [], [{ x: 30, y: 0, w: 75, h: 54 }], 0.1);
  assert.ok(v.vy > 0, `vy ${v.vy}`);
});

test('speed stays between the limits', () => {
  assert.equal(MIN_SPEED, 30);
  assert.equal(MAX_SPEED, 140);
  assert.ok(speed(steer({ x: 0, y: 0, vx: 500, vy: 0 }, [], [], 0.1)) <= MAX_SPEED + 1e-9);
  assert.ok(speed(steer({ x: 0, y: 0, vx: 5, vy: 0 }, [], [], 0.1)) >= MIN_SPEED - 1e-9);
});

test('a mover far from everything keeps its heading', () => {
  const v = steer({ x: 0, y: 0, vx: 60, vy: 80 }, [], [{ x: 1000, y: 1000, w: 75, h: 54 }], 0.1);
  assert.ok(Math.abs(Math.atan2(v.vy, v.vx) - Math.atan2(80, 60)) < 1e-9);
});

test('gravity strength is adjustable and zero gravity ignores planets', () => {
  const body = { id: 'b1', kind: 'planet', x: 300, y: 0, r: 80, seed: 0.1, icons: [] };
  const strong = steer({ x: 0, y: 0, vx: 0, vy: 100 }, [body], [], 0.1);
  const weak = steer({ x: 0, y: 0, vx: 0, vy: 100 }, [body], [], 0.1, 220);
  const none = steer({ x: 0, y: 0, vx: 0, vy: 100 }, [body], [], 0.1, 0);
  assert.ok(weak.vx > 0 && weak.vx < strong.vx);
  assert.equal(none.vx, 0);
});

test('a planet bends a passing mover toward it', () => {
  const body = { id: 'b1', kind: 'planet', x: 300, y: 0, r: 80, seed: 0.1, icons: [] };
  const v = steer({ x: 0, y: 0, vx: 0, vy: 100 }, [body], [], 0.1);
  assert.ok(v.vx > 0, `vx ${v.vx}`);
});
