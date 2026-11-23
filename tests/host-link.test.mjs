import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIconsMessage, sampleIcons } from '../themes/shared/host-link.js';

test('icons message converts physical px to CSS px', () => {
  const rects = parseIconsMessage({ t: 'icons', r: [[0, 5, 94, 72]] }, 1.25);
  assert.equal(rects.length, 1);
  const [r] = rects;
  assert.equal(r.x, 0);
  assert.equal(r.y, 4);
  assert.ok(Math.abs(r.w - 75.2) < 1e-9);
  assert.ok(Math.abs(r.h - 53.6) < 1e-9);
});

test('empty icons message gives empty list', () => {
  assert.deepEqual(parseIconsMessage({ t: 'icons', r: [] }, 1), []);
});

test('non-icons message gives null', () => {
  assert.equal(parseIconsMessage({ t: 'pause', v: true }, 1), null);
});

test('sample icons mimic the user layout and stay inside the view', () => {
  const view = { w: 1536, h: 864 };
  const icons = sampleIcons(view);
  assert.equal(icons.length, 60);
  for (const r of icons) {
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= view.w && r.y + r.h <= view.h);
  }
});
