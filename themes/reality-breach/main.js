import { connectHost, reportError } from '../shared/host-link.js';
import { createEvents } from './scene/events.js';
import { createChaos } from './scene/chaos.js';
import { createSkin } from './render/skin.js';
import { createEffects } from './render/effects.js';

const FRAME_MS = 1000 / 30;
// ?dev=1 runs the waiting times ten times faster, so you can see everything without sitting still.
const SPEED = new URLSearchParams(location.search).has('dev') ? 10 : 1;

const skinCanvas = document.getElementById('skin');
let skin;
try {
  skin = createSkin(skinCanvas);
} catch (e) {
  reportError('renderer: ' + e.message);
  throw e;
}
const effects = createEffects(document.getElementById('fx'));
const events = createEvents();
const chaos = createChaos(Math.random, SPEED);

skinCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => location.reload(), 3000); });

let icons = [];
// Scene time in seconds. It only advances while drawing, so a rip is not skipped by a pause.
let time = 0, last = 0, raf = 0, paused = false;

function resize() {
  const view = { w: innerWidth, h: innerHeight };
  skin.resize(view, devicePixelRatio || 1);
  effects.resize(view, devicePixelRatio || 1);
  skin.setIcons(icons);
  effects.setIcons(icons);
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const gap = now - last;
  if (gap < FRAME_MS - 1) return;
  last = now;
  time += Math.min(gap, 100) / 1000;
  const tears = events.tears(time);
  chaos.update(time, icons, { w: innerWidth, h: innerHeight });
  const wild = chaos.state();
  skin.render(time, tears, wild.press);
  // Must follow skin.render in the same task: the shatter copies the skin canvas.
  effects.draw(time, tears, events.slams(time), wild, skinCanvas);
}

function setPaused(p) {
  if (p === paused) return;
  paused = p;
  if (paused) cancelAnimationFrame(raf);
  else { last = 0; raf = requestAnimationFrame(frame); }
}

resize();
addEventListener('resize', resize);
connectHost({
  onIcons: (rects) => {
    icons = rects;
    if (events.setIcons(rects, time, { w: innerWidth, h: innerHeight })) chaos.disturb(time);
    skin.setIcons(rects);
    effects.setIcons(rects);
  },
  onPause: setPaused,
});
raf = requestAnimationFrame(frame);
