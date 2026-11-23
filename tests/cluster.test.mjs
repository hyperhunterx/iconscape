import test from 'node:test';
import assert from 'node:assert/strict';
import { enclosingCircle, rectCorners, distToRect } from '../themes/deep-space/scene/geometry.js';
import { clusterIcons } from '../themes/deep-space/scene/cluster.js';
import { userDesktop, icon } from './helpers.mjs';

test('enclosing circle of a square fits its corners', () => {
  const c = enclosingCircle(rectCorners({ x: 0, y: 0, w: 100, h: 100 }));
  assert.ok(Math.abs(c.x - 50) < 0.01 && Math.abs(c.y - 50) < 0.01);
  assert.ok(Math.abs(c.r - 70.71) < 0.01);
});

test('enclosing circle of one point has zero radius', () => {
  assert.deepEqual(enclosingCircle([{ x: 3, y: 4 }]), { x: 3, y: 4, r: 0 });
});

test('enclosing circle contains every point of a random cloud', () => {
  const pts = Array.from({ length: 200 }, (_, i) => ({ x: Math.sin(i * 12.9) * 300, y: Math.cos(i * 7.3) * 180 }));
  const c = enclosingCircle(pts);
  for (const p of pts) assert.ok(Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 1e-6);
});

test('distance to rect is zero inside and euclidean outside', () => {
  const r = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(distToRect(5, 5, r), 0);
  assert.equal(distToRect(13, 14, r), 5);
});

test('icons 10px apart join one cluster', () => {
  assert.equal(clusterIcons([icon(0, 0), icon(85, 0)]).length, 1);
});

test('icons 200px apart stay separate', () => {
  assert.equal(clusterIcons([icon(0, 0), icon(275, 0)]).length, 2);
});

test('the user desktop is one cluster of 57', () => {
  const clusters = clusterIcons(userDesktop());
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].length, 57);
});

test('no icons, no clusters', () => {
  assert.deepEqual(clusterIcons([]), []);
});
