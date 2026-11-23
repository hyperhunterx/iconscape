import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout } from '../themes/deep-space/scene/layout.js';
import { rectCorners } from '../themes/deep-space/scene/geometry.js';
import { userDesktop, icon, USER_VIEW } from './helpers.mjs';

const iconBodies = (L) => L.bodies.filter((b) => b.kind !== 'distant');
const distant = (L) => L.bodies.filter((b) => b.kind === 'distant');
const overlaps = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;

test('user desktop becomes one horizon planet off the left edge', () => {
  const rects = userDesktop();
  const L = buildLayout(rects, USER_VIEW);
  const bodies = iconBodies(L);
  assert.equal(bodies.length, 1);
  const h = bodies[0];
  assert.equal(h.kind, 'horizon');
  assert.ok(h.x < 0);
  for (const r of rects) for (const p of rectCorners(r)) assert.ok(Math.hypot(p.x - h.x, p.y - h.y) <= h.r);
  assert.ok(h.x + h.r >= 470 && h.x + h.r <= 620, `limb at ${h.x + h.r}`);
  assert.ok(L.sun.x > 600);
});

test('user desktop gets 2-3 distant worlds clear of the horizon and sun', () => {
  const L = buildLayout(userDesktop(), USER_VIEW);
  const d = distant(L);
  assert.ok(d.length >= 2 && d.length <= 3, `got ${d.length}`);
  const h = iconBodies(L)[0];
  for (const w of d) {
    assert.ok(!overlaps(w, h));
    assert.ok(!overlaps(w, L.sun));
  }
});

test('distant worlds shrink in turn so they do not look cloned', () => {
  const d = distant(buildLayout([], USER_VIEW));
  for (let i = 1; i < d.length; i++) assert.ok(d[i].r < d[i - 1].r * 0.9, `r ${d[i].r} vs ${d[i - 1].r}`);
});

test('three tight icons in the middle make a planet', () => {
  const L = buildLayout([icon(700, 400), icon(776, 400), icon(700, 488)], USER_VIEW);
  const b = iconBodies(L);
  assert.equal(b.length, 1);
  assert.equal(b[0].kind, 'planet');
});

test('a lone icon makes a moon', () => {
  const b = iconBodies(buildLayout([icon(700, 400)], USER_VIEW));
  assert.equal(b.length, 1);
  assert.equal(b[0].kind, 'moon');
  assert.ok(b[0].r >= 16);
});

test('empty desktop still has a sun and distant worlds', () => {
  const L = buildLayout([], USER_VIEW);
  assert.equal(iconBodies(L).length, 0);
  assert.ok(L.sun.x > 0 && L.sun.x < USER_VIEW.w && L.sun.y > 0 && L.sun.y < USER_VIEW.h);
  const n = distant(L).length;
  assert.ok(n >= 2 && n <= 3, `got ${n}`);
});

test('off-screen and overlapping icons give finite positive radii', () => {
  const L = buildLayout([{ x: -40, y: -20, w: 75, h: 54 }, icon(600, 300), icon(610, 310)], USER_VIEW);
  for (const b of L.bodies) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.r) && b.r > 0);
  }
});

test('icons entirely outside the view are ignored', () => {
  const L = buildLayout([{ x: 2000, y: 100, w: 75, h: 54 }], USER_VIEW);
  assert.equal(iconBodies(L).length, 0);
});

test('300 icons lay out in under 50 ms', () => {
  const rects = Array.from({ length: 300 }, (_, i) => icon((i * 137) % 1450, (i * 89) % 800));
  const t0 = performance.now();
  buildLayout(rects, USER_VIEW);
  assert.ok(performance.now() - t0 < 50);
});
