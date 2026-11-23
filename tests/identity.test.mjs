import test from 'node:test';
import assert from 'node:assert/strict';
import { assignSeeds, seedFromCentre } from '../themes/deep-space/scene/identity.js';
import { loadBodies, saveBodies } from '../themes/deep-space/scene/persist.js';
import { buildLayout } from '../themes/deep-space/scene/layout.js';
import { icon, USER_VIEW } from './helpers.mjs';

const moonsOf = (bodies) => bodies.filter((b) => b.kind === 'moon');
const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

test('nudging an icon keeps its moon identity', () => {
  const first = assignSeeds([], buildLayout([icon(700, 400)], USER_VIEW).bodies);
  const nudged = assignSeeds(first, buildLayout([icon(710, 400)], USER_VIEW).bodies);
  const [a] = moonsOf(first), [b] = moonsOf(nudged);
  assert.equal(b.id, a.id);
  assert.equal(b.seed, a.seed);
});

test('a new far-away moon gets a fresh id', () => {
  const first = assignSeeds([], buildLayout([icon(700, 400)], USER_VIEW).bodies);
  const next = assignSeeds(first, buildLayout([icon(700, 400), icon(200, 700)], USER_VIEW).bodies);
  const ids = moonsOf(next).map((b) => b.id);
  assert.equal(new Set(ids).size, 2);
  assert.ok(ids.includes(moonsOf(first)[0].id));
});

test('a horizon planet never morphs into a regular planet', () => {
  const horizon = { id: 'b1', kind: 'horizon', x: -900, y: 400, r: 1500, seed: 0.3, icons: [] };
  const planet = { id: '', kind: 'planet', x: 300, y: 300, r: 200, seed: 0, icons: [] };
  const [next] = assignSeeds([horizon], [planet]);
  assert.notEqual(next.id, 'b1');
});

test('every assigned body has a unique non-empty id', () => {
  const bodies = assignSeeds([], buildLayout([icon(100, 100), icon(700, 400)], USER_VIEW).bodies);
  const ids = bodies.map((b) => b.id);
  assert.ok(ids.every((id) => id.length > 0));
  assert.equal(new Set(ids).size, ids.length);
});

test('seedFromCentre is deterministic and in [0,1)', () => {
  const a = seedFromCentre(123, 456, 'planet');
  assert.equal(a, seedFromCentre(123, 456, 'planet'));
  assert.ok(a >= 0 && a < 1);
  assert.notEqual(a, seedFromCentre(900, 456, 'planet'));
});

test('bodies survive a save and load round-trip', () => {
  const storage = memoryStorage();
  const bodies = assignSeeds([], buildLayout([icon(700, 400)], USER_VIEW).bodies);
  saveBodies(storage, bodies);
  const loaded = loadBodies(storage);
  assert.equal(loaded.length, bodies.length);
  assert.deepEqual(loaded.map((b) => [b.id, b.seed, b.kind]), bodies.map((b) => [b.id, b.seed, b.kind]));
});

test('corrupt or missing saved state loads as empty', () => {
  const bad = memoryStorage();
  bad.setItem('iconscape.deep-space.bodies', '{not json');
  assert.deepEqual(loadBodies(bad), []);
  assert.deepEqual(loadBodies(memoryStorage()), []);
  assert.deepEqual(loadBodies({ getItem: () => { throw new Error('blocked'); } }), []);
});
