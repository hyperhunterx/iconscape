import test from 'node:test';
import assert from 'node:assert/strict';
import { createChaos, eyeState, pickSpot, shatterState, EYE_LIFE, SHATTER_LIFE } from '../themes/reality-breach/scene/chaos.js';
import { icon, userDesktop, USER_VIEW } from './helpers.mjs';

const run = (chaos, to, icons = []) => { chaos.update(to, icons, USER_VIEW); return chaos.state(); };

test('nothing is cracked or watching at the start', () => {
  const s = run(createChaos(), 0);
  assert.equal(s.cracks, 0);
  assert.equal(s.eye, null);
  assert.equal(s.shatter, null);
});

test('cracks grow while nobody touches the icons, and heal after a move', () => {
  const chaos = createChaos();
  run(chaos, 0);
  assert.equal(run(chaos, 59).cracks, 0);
  assert.equal(run(chaos, 200).cracks, 1);
  chaos.disturb(200);
  assert.ok(run(chaos, 201).cracks > 0);
  assert.equal(run(chaos, 203).cracks, 0);
});

test('the eye opens after two quiet minutes and shuts when an icon moves', () => {
  const chaos = createChaos();
  run(chaos, 0);
  assert.equal(run(chaos, 119).eye, null);
  run(chaos, 120);
  assert.ok(run(chaos, 124).eye.open > 0.9);
  chaos.disturb(124);
  assert.equal(run(chaos, 125).eye, null);
});

test('the screen shatters on schedule and puts itself back', () => {
  const chaos = createChaos();
  run(chaos, 0);
  assert.ok(run(chaos, 600).shatter);
  assert.equal(run(chaos, 600 + SHATTER_LIFE).shatter, null);
  assert.equal(shatterState(4).apart, 1);
  assert.equal(shatterState(SHATTER_LIFE).apart, 0);
});

test('dev speed shows everything within about a minute', () => {
  const chaos = createChaos(Math.random, 10);
  run(chaos, 0);
  run(chaos, 12);
  assert.ok(run(chaos, 18).eye);
  assert.ok(run(chaos, 60).shatter);
});

test('the eye starts and ends shut', () => {
  assert.equal(eyeState(0).open, 0);
  assert.equal(eyeState(EYE_LIFE).open, 0);
  assert.equal(eyeState(7).open, 0);
});

test('a spot for the eye stays clear of the icons', () => {
  const spot = pickSpot(userDesktop(), USER_VIEW);
  assert.ok(userDesktop().every((r) => Math.hypot(r.x - spot.x, r.y - spot.y) > 60));
  assert.ok(pickSpot([icon(0, 0)], USER_VIEW).room > 100);
});
