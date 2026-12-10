import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, phaseState, ALIEN_COUNT, CHARGE, RISE, SHOW } from '../themes/alien-surge/scene/cycle.js';

const SLAM = CHARGE + RISE;
const ACTIVE = SLAM + SHOW;

test('the dial spins up, slams, then an alien comes out', () => {
  assert.equal(phaseState(0).portal, 0);
  assert.ok(phaseState(CHARGE).spin > 0.9);
  assert.equal(phaseState(CHARGE).shock, -1);
  assert.ok(phaseState(SLAM + 0.1).shock >= 0);
  assert.equal(phaseState(SLAM + 5).emerge, 1);
  assert.equal(phaseState(ACTIVE).portal, 0);
  assert.equal(phaseState(ACTIVE).emerge, 0);
});

test('each transformation brings the next alien and wraps around', () => {
  const cycle = createCycle(2);
  const seen = [];
  for (let i = 0; i <= ALIEN_COUNT; i++) seen.push(cycle.state(1 + i * (ACTIVE + 2) + 8).alien);
  assert.deepEqual(seen, [0, 1, 2, 3, 0]);
});

test('moving an icon during the quiet gap starts a transformation at once', () => {
  const cycle = createCycle(100);
  const quiet = 1 + ACTIVE + 10;
  assert.ok(cycle.state(quiet).age < 0);
  cycle.trigger(quiet);
  assert.equal(cycle.state(quiet).age, 0);
});

test('moving an icon does not restart a running transformation', () => {
  const cycle = createCycle();
  cycle.trigger(5);
  assert.equal(cycle.state(5).age, 4);
});
