import test from 'node:test';
import assert from 'node:assert/strict';
import { packBodies, MAX_BODIES } from '../themes/deep-space/render/pack.js';

const body = (i, kind = 'planet', r = 10 + i) => ({ id: `b${i}`, kind, x: i, y: i, r, seed: (i * 0.137) % 1, icons: [] });

test('at most 24 bodies are packed, largest first', () => {
  const bodies = Array.from({ length: 30 }, (_, i) => body(i));
  const p = packBodies(bodies, 1.25);
  assert.equal(MAX_BODIES, 24);
  assert.equal(p.count, 24);
  assert.equal(p.a.length, 96);
  assert.equal(p.a[2], 39 * 1.25);
  assert.ok(p.a[2] >= p.a[6]);
});

test('positions and radius are scaled to canvas pixels', () => {
  const p = packBodies([{ ...body(0), x: 100, y: 50, r: 200 }], 2);
  assert.deepEqual([...p.a.slice(0, 3)], [200, 100, 400]);
});

test('moons and horizon planets never get rings', () => {
  for (let i = 0; i < 50; i++) {
    const s = i / 50;
    for (const kind of ['moon', 'horizon']) {
      const p = packBodies([{ ...body(0, kind, 300), seed: s }], 1);
      assert.equal(p.b[2], 0);
    }
  }
});

test('some large planets get rings with a tilt in range', () => {
  const tilts = Array.from({ length: 50 }, (_, i) => packBodies([{ ...body(0, 'planet', 300), seed: i / 50 }], 1).b[2]);
  const ringed = tilts.filter((t) => t > 0);
  assert.ok(ringed.length > 0);
  for (const t of ringed) assert.ok(t >= 0.25 && t <= 0.6);
});

test('distant worlds are hazed, others are not', () => {
  assert.ok(Math.abs(packBodies([body(0, 'distant')], 1).b[3] - 0.35) < 1e-6);
  assert.equal(packBodies([body(0, 'planet')], 1).b[3], 0);
});

test('horizon planets are only gas or ice giants', () => {
  for (let i = 0; i < 40; i++) {
    const t = packBodies([{ ...body(0, 'horizon', 900), seed: i / 40 }], 1).b[1];
    assert.ok(t === 0 || t === 2, `type ${t}`);
  }
});

test('type index comes from the seed', () => {
  assert.equal(packBodies([{ ...body(0), seed: 0.8 }], 1).b[1], 3);
  assert.equal(packBodies([{ ...body(0), seed: 0.1 }], 1).b[1], 0);
});
