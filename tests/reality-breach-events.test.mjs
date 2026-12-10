import test from 'node:test';
import assert from 'node:assert/strict';
import { createEvents, diffIcons, pickDirections, tearState, TEAR_LIFE } from '../themes/reality-breach/scene/events.js';
import { icon, userDesktop, USER_VIEW } from './helpers.mjs';

test('moving one icon gives one removed and one added', () => {
  const d = diffIcons([icon(0, 0), icon(76, 0)], [icon(0, 0), icon(400, 300)]);
  assert.deepEqual(d.removed, [icon(76, 0)]);
  assert.deepEqual(d.added, [icon(400, 300)]);
});

test('a renamed icon with a taller label has not moved', () => {
  const d = diffIcons([icon(0, 0)], [{ x: 0, y: 0, w: 75, h: 70 }]);
  assert.equal(d.removed.length + d.added.length, 0);
});

test('the first icon list never rips the screen', () => {
  const events = createEvents();
  events.setIcons(userDesktop(), 0, USER_VIEW);
  assert.equal(events.tears(0.1).length, 0);
});

test('a drag rips the old spot, nails the new one, and heals', () => {
  const events = createEvents(() => 0.5);
  events.setIcons([icon(0, 0)], 0, USER_VIEW);
  events.setIcons([icon(380, 424)], 1, USER_VIEW);
  const [tear] = events.tears(1.5);
  assert.equal(tear.x, 37.5);
  assert.equal(tear.angles.length, 5);
  assert.equal(events.slams(1.5)[0].x, 417.5);
  assert.equal(events.tears(1 + TEAR_LIFE).length, 0);
});

test('hiding or reshuffling all icons does not rip', () => {
  const events = createEvents();
  events.setIcons(userDesktop(), 0, USER_VIEW);
  events.setIcons([], 1, USER_VIEW);
  assert.equal(events.tears(1.1).length, 0);
});

test('a rip is open at first and closed and sewn at the end', () => {
  assert.equal(tearState(0).open, 0);
  assert.ok(tearState(1).open > 0.9);
  assert.equal(tearState(5).open, 0);
  assert.equal(tearState(5).stitch, 1);
  assert.equal(tearState(TEAR_LIFE).scar, 0);
});

test('tentacles from a corner point back into the screen', () => {
  for (const a of pickDirections({ x: 10, y: 10 }, [], USER_VIEW, 3)) {
    assert.ok(Math.cos(a) >= -1e-9 && Math.sin(a) >= -1e-9);
  }
});
