import test from 'node:test';
import assert from 'node:assert/strict';
import { boltPath, clearance, placeScene } from '../themes/alien-surge/scene/place.js';
import { icon, userDesktop, USER_VIEW } from './helpers.mjs';

test('portal and watch keep clear of the icons and of each other', () => {
  const icons = userDesktop();
  const { portal, watch } = placeScene(icons, USER_VIEW);
  for (const c of [portal, watch]) assert.ok(clearance(c.x, c.y, icons) >= c.r);
  assert.ok(Math.hypot(portal.x - watch.x, portal.y - watch.y) >= portal.r + watch.r);
});

test('an empty or completely full screen still gets a scene', () => {
  const full = [];
  for (let x = 0; x < USER_VIEW.w; x += 76) for (let y = 0; y < USER_VIEW.h; y += 84) full.push(icon(x, y));
  for (const icons of [[], full]) {
    const { portal, watch } = placeScene(icons, USER_VIEW);
    for (const c of [portal, watch]) assert.ok(c.r >= 70 && Number.isFinite(c.x) && Number.isFinite(c.y));
  }
});

test('an arc keeps its ends and bows away from an icon in its way', () => {
  const blocker = { x: 450, y: 380, w: 100, h: 60 };
  const path = boltPath({ x: 100, y: 400 }, { x: 900, y: 400 }, [blocker], () => 0.5);
  assert.deepEqual(path[0], { x: 100, y: 400 });
  assert.ok(Math.abs(path.at(-1).x - 900) < 1e-6);
  assert.ok(path.every((p) => clearance(p.x, p.y, [blocker]) > 0));
});
