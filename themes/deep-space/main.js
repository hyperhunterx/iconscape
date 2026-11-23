import { connectHost, reportError } from '../shared/host-link.js';
import { stepQuality, INITIAL_QUALITY } from './scene/quality.js';
import { buildLayout } from './scene/layout.js';
import { assignSeeds } from './scene/identity.js';
import { loadBodies, saveBodies } from './scene/persist.js';
import { tweenLayout } from './scene/tween.js';
import { createSpaceRenderer } from './render/space-renderer.js';
import { createSprites } from './render/sprites.js';

const BODY_MS = 800, SUN_MS = 1500, FRAME_MS = 1000 / 30;
const DEV = new URLSearchParams(location.search).has('dev');

const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const store = storage || { getItem: () => null, setItem: () => {} };
const bgSeed = (() => {
  const v = Number(store.getItem('iconscape.deep-space.bgseed'));
  if (Number.isFinite(v) && v > 0) return v;
  const s = Math.random() * 0.98 + 0.01;
  try { store.setItem('iconscape.deep-space.bgseed', String(s)); } catch { /* ignore */ }
  return s;
})();

const glCanvas = document.getElementById('gl');
let renderer;
try {
  renderer = createSpaceRenderer(glCanvas);
} catch (e) {
  reportError('renderer: ' + e.message);
  throw e;
}
const sprites = createSprites(document.getElementById('sprites'));

// GPU reset (driver update, sleep/resume): reload the page; seeds persist, so the scene comes back identical.
glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 3000); });
glCanvas.addEventListener('webglcontextrestored', () => location.reload());

let icons = [];
let qs = INITIAL_QUALITY;
let target = null;
let from = null;
let changedAt = 0;
let saved = loadBodies(store);

const view = () => ({ w: innerWidth, h: innerHeight });
const scale = () => (devicePixelRatio || 1) * qs.quality;

function relayout() {
  const built = buildLayout(icons, view());
  const prev = target ? target.bodies : saved;
  built.bodies = assignSeeds(prev, built.bodies);
  from = target ? current(performance.now()) : { bodies: [], sun: built.sun, view: built.view };
  from.bodies = from.bodies.filter((b) => !b.leaving || b.r > 0.5);
  target = built;
  changedAt = performance.now();
  saveBodies(store, target.bodies);
  renderer.setIconMask(icons);
  const before = new Set(from.bodies.map((b) => b.id)), after = new Set(target.bodies.map((b) => b.id));
  for (const b of target.bodies) if (!before.has(b.id) && b.kind !== 'horizon') sprites.burst(b.x, b.y, b.r, true);
  for (const b of from.bodies) if (!after.has(b.id) && b.kind !== 'horizon') sprites.burst(b.x, b.y, b.r, false);
}

function current(now) {
  if (!target) return null;
  const t = now - changedAt;
  if (t >= SUN_MS) return target;
  return tweenLayout(from, target, t / BODY_MS, t / SUN_MS);
}

function resize() {
  const k = scale();
  renderer.resize(Math.round(innerWidth * k), Math.round(innerHeight * k), k, bgSeed);
  if (target) relayout();
}

let raf = 0, last = 0, paused = false;
const stats = { frames: 0, since: 0 };
const readout = DEV ? Object.assign(document.body.appendChild(document.createElement('div')), { id: 'readout' }) : null;

function frame(now) {
  raf = requestAnimationFrame(frame);
  const gap = now - last;
  if (gap < FRAME_MS - 1) return;
  last = now;
  const L = current(now);
  if (L) {
    renderer.render(L, now / 1000);
    sprites.update(L, icons, Math.min(gap, 100) / 1000, now / 1000);
    sprites.draw(scale());
  }
  autoQuality(now, gap);
}

function autoQuality(now, gap) {
  stats.frames++;
  const before = qs.quality;
  qs = stepQuality(qs, now, gap);
  if (qs.quality !== before) resize();
  if (readout && now - stats.since > 1000) {
    readout.textContent = `${stats.frames} fps · scale ${qs.quality} · ${glCanvas.width}×${glCanvas.height}`;
    stats.frames = 0; stats.since = now;
  }
}

function setPaused(p) {
  if (p === paused) return;
  paused = p;
  if (paused) cancelAnimationFrame(raf);
  else { last = 0; raf = requestAnimationFrame(frame); }
}

resize();
addEventListener('resize', resize);
connectHost({ onIcons: (r) => { icons = r; relayout(); }, onPause: setPaused });
raf = requestAnimationFrame(frame);
