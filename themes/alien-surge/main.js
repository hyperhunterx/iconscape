import { connectHost, reportError } from '../shared/host-link.js';
import { createCycle } from './scene/cycle.js';
import { placeScene } from './scene/place.js';
import { createGl } from './render/gl.js';
import { createEffects } from './render/effects.js';
import { SKY } from './render/sky.glsl.js';

const params = new URLSearchParams(location.search);
// ?dev=1 shortens the quiet gap between transformations. ?t=12 freezes the scene at 12 s (screenshots).
// ?lite=1 or ?lite=0 forces light mode on or off; otherwise it is on when there is no graphics acceleration.
const cycle = createCycle(params.has('dev') ? 2 : 14);
const frozen = params.has('t') ? Number(params.get('t')) : null;

const bg = document.getElementById('bg');
const bgCtx = bg.getContext('2d');
const sky = document.createElement('canvas');
let gl, effects, lite, frameMs;
try {
  gl = createGl();
  lite = params.has('lite') ? params.get('lite') === '1' : gl.software;
  frameMs = 1000 / (lite ? 20 : 30);
  effects = createEffects(document.getElementById('fx'), gl, lite);
} catch (e) {
  reportError('renderer: ' + e.message);
  throw e;
}
gl.onLost(() => setTimeout(() => location.reload(), 3000));

const view = () => ({ w: innerWidth, h: innerHeight });
let icons = [], place = null, target = null;
// Scene time in seconds. It only advances while drawing, so nothing is skipped by a pause.
let time = 0, last = 0, raf = 0, paused = false, seen = false;

/** The sky is expensive, so it is drawn once per size and only re-shaded when icons move. */
function paintSky() {
  bgCtx.drawImage(sky, 0, 0);
  const k = bg.width / innerWidth;
  bgCtx.fillStyle = 'rgba(1,4,8,0.09)';
  for (const r of icons) {
    for (const pad of [14, 7, 1]) {
      bgCtx.beginPath();
      bgCtx.roundRect((r.x - pad) * k, (r.y - pad) * k, (r.w + pad * 2) * k, (r.h + pad * 2) * k, (10 + pad) * k);
      bgCtx.fill();
    }
  }
}

function resize() {
  const v = view(), ratio = Math.min(devicePixelRatio || 1, lite ? 1 : 1.5);
  bg.width = sky.width = Math.round(v.w * ratio);
  bg.height = sky.height = Math.round(v.h * ratio);
  const f = gl.draw(SKY, sky.width, sky.height, {});
  sky.getContext('2d').drawImage(f.source, f.sx, f.sy, f.sw, f.sh, 0, 0, sky.width, sky.height);
  paintSky();
  effects.resize(v, devicePixelRatio || 1);
  effects.setIcons(icons);
  place = target = placeScene(icons, v);
}

/** Glides towards the target so the scene never jumps when icons move. */
function glide(from, to, k) {
  const mix = (a, b) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + (b.r - a.r) * k });
  return { portal: mix(from.portal, to.portal), watch: mix(from.watch, to.watch) };
}

function draw(dt) {
  place = glide(place, target, 1 - Math.exp(-dt * 4));
  effects.draw(time, cycle.state(time), place);
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const gap = now - last;
  if (gap < frameMs - 1) return;
  last = now;
  const dt = Math.min(gap, 100) / 1000;
  time += dt;
  draw(dt);
}

function setPaused(p) {
  if (p === paused) return;
  paused = p;
  if (paused) cancelAnimationFrame(raf);
  else if (frozen === null) { last = 0; raf = requestAnimationFrame(frame); }
}

resize();
addEventListener('resize', () => { resize(); if (frozen !== null) draw(0); });
connectHost({
  onIcons: (rects) => {
    const changed = seen && JSON.stringify(rects) !== JSON.stringify(icons);
    icons = rects;
    effects.setIcons(rects);
    paintSky();
    target = placeScene(rects, view());
    if (!seen) place = target;
    seen = true;
    if (changed) cycle.trigger(time);
    if (frozen !== null) draw(0);
  },
  onPause: setPaused,
});
if (frozen === null) raf = requestAnimationFrame(frame);
else { time = frozen; draw(0); }
