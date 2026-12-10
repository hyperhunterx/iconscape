// 2D layer: portal, aliens, watch, lightning, shockwave and particles.

import { boltPath } from '../scene/place.js';
import { ALIENS } from './aliens.glsl.js';
import { WATCH } from './watch.glsl.js';
import { PORTAL } from './sky.glsl.js';

const TAU = Math.PI * 2;
const LITE_PX = 420; // size of the saved images in light mode
const WATCH_COLOR = [40, 255, 185];
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
const frac = (v) => v - Math.floor(v);
const rand = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);

export function createEffects(canvas, gl, lite) {
  const ctx = canvas.getContext('2d');
  let view = { w: 1, h: 1 }, dpr = 1, icons = [];

  const blit = (frame, x, y, w, h) => ctx.drawImage(frame.source, frame.sx, frame.sy, frame.sw, frame.sh, x, y, w, h);

  const saved = new Map();
  /** Full mode renders live. Light mode renders each look once and reuses the picture. */
  function sprite(key, shader, px, uniforms) {
    if (!lite) return gl.draw(shader, px, px, uniforms);
    let image = saved.get(key);
    if (!image) {
      const copy = document.createElement('canvas');
      copy.width = copy.height = LITE_PX;
      const f = gl.draw(shader, LITE_PX, LITE_PX, { ...uniforms, uTime: 2 });
      copy.getContext('2d').drawImage(f.source, f.sx, f.sy, f.sw, f.sh, 0, 0, LITE_PX, LITE_PX);
      image = { source: copy, sx: 0, sy: 0, sw: LITE_PX, sh: LITE_PX };
      saved.set(key, image);
    }
    return image;
  }

  /** Draws a frame centred on (x, y), turned by `angle`. */
  function place2d(frame, x, y, size, angle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    blit(frame, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  function glow(x, y, r, color, a) {
    if (a <= 0.003 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function bolt(a, b, color, width, alpha) {
    const points = boltPath(a, b, icons, Math.random);
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    const layers = [[width * 6, rgba(color, alpha * 0.12)], [width * 2.5, rgba(color, alpha * 0.4)], [width, `rgba(240,255,252,${alpha})`]];
    for (const [w, style] of layers) {
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
  }

  /** Sparks that drift upward and wrap around. */
  function embers(time) {
    for (let i = 0; i < 70; i++) {
      const k = frac(time * (0.015 + rand(i) * 0.035) + rand(i + 9));
      const x = rand(i + 3) * view.w + Math.sin(time * 0.6 + i) * 18;
      const y = view.h * (1.05 - k * 1.1);
      ctx.fillStyle = rgba(WATCH_COLOR, Math.sin(k * Math.PI) * 0.55);
      ctx.beginPath();
      ctx.arc(x, y, 0.6 + rand(i + 5) * 1.6, 0, TAU);
      ctx.fill();
    }
  }

  /** Rocks that lift off and circle the portal while it is open. */
  function debris(time, portal, open, color) {
    for (let i = 0; i < 16; i++) {
      const a = rand(i + 21) * TAU + time * (0.15 + rand(i) * 0.25);
      const d = portal.r * (1.05 + rand(i + 4) * 0.55);
      const s = (3 + rand(i + 8) * 11) * open;
      ctx.save();
      ctx.translate(portal.x + Math.cos(a) * d, portal.y + Math.sin(a) * d * 0.7);
      ctx.rotate(time * (rand(i + 2) - 0.5) * 3);
      ctx.beginPath();
      for (let v = 0; v < 6; v++) {
        const t = (v / 6) * TAU, r = s * (0.6 + rand(i * 7 + v) * 0.6);
        if (v) ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        else ctx.moveTo(Math.cos(t) * r, Math.sin(t) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#0b1216';
      ctx.fill();
      ctx.strokeStyle = rgba(color, 0.7 * open);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  function shockwave(age, from) {
    const k = age / 1.8, reach = Math.hypot(view.w, view.h);
    ctx.globalCompositeOperation = 'lighter';
    for (const [delay, width] of [[0, 26], [0.09, 8], [0.2, 3]]) {
      const t = k - delay;
      if (t <= 0) continue;
      ctx.beginPath();
      ctx.arc(from.x, from.y, reach * (1 - (1 - t) ** 3), 0, TAU);
      ctx.lineWidth = width * (1 - k);
      ctx.strokeStyle = rgba(WATCH_COLOR, 0.8 * (1 - k));
      ctx.stroke();
    }
    glow(from.x, from.y, reach * 0.7, WATCH_COLOR, Math.max(0, 0.85 - age * 1.6));
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Thins everything out under the icons so their labels stay readable. */
  function clearIcons() {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (const r of icons) {
      for (const pad of [8, 3]) ctx.fillRect(r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  return {
    resize(v, ratio) {
      view = v;
      dpr = Math.min(ratio, lite ? 1 : 1.5);
      canvas.width = Math.round(v.w * dpr);
      canvas.height = Math.round(v.h * dpr);
    },
    setIcons(next) { icons = next; },
    draw(time, state, place) {
      const { portal, watch } = place;
      const alien = ALIENS[state.alien];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, view.w, view.h);
      ctx.lineCap = ctx.lineJoin = 'round';
      if (state.shock >= 0) {
        const jolt = Math.max(0, 1 - state.shock * 1.7) * 9;
        ctx.translate((Math.random() - 0.5) * jolt, (Math.random() - 0.5) * jolt);
      }
      embers(time);

      if (state.portal > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        glow(portal.x, portal.y, portal.r * 2.1, alien.color, 0.28 * state.portal);
        ctx.globalCompositeOperation = 'source-over';
        const size = portal.r * 2.5;
        const px = Math.round(Math.min(640, size * dpr));
        const uniforms = { uTime: time, uOpen: lite ? 0.8 : state.portal * 0.8, uColor: alien.color.map((c) => c / 255) };
        const frame = sprite('portal' + state.alien, PORTAL, px, uniforms);
        // A saved portal grows and spins as a picture instead.
        if (lite) place2d(frame, portal.x, portal.y, size * state.portal, -time * 1.3);
        else place2d(frame, portal.x, portal.y, size);
        debris(time, portal, state.portal, alien.color);
      }

      if (state.emerge > 0.01) {
        // The alien bursts forward out of the portal.
        const size = portal.r * 2.7 * (0.2 + 0.8 * state.emerge);
        const px = Math.round(Math.min(640, portal.r * 2.7 * dpr * 0.8));
        ctx.globalAlpha = Math.min(1, state.emerge * 1.8);
        const frame = sprite('alien' + state.alien, alien.shader, px, { uTime: time });
        if (lite) {
          const breathe = 1 + 0.015 * Math.sin(time * 2.4);
          place2d(frame, portal.x, portal.y + Math.sin(time * 1.6) * portal.r * 0.035, size * breathe, Math.sin(time * 0.7) * 0.04);
        } else place2d(frame, portal.x, portal.y, size);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          if (Math.random() > 0.25 * state.emerge) continue;
          const a = Math.random() * TAU;
          bolt({ x: portal.x + Math.cos(a) * portal.r * 0.75, y: portal.y + Math.sin(a) * portal.r * 0.75 },
            { x: portal.x + Math.cos(a + 0.5) * portal.r * 1.45, y: portal.y + Math.sin(a + 0.5) * portal.r * 1.45 },
            alien.color, 1.2, state.emerge);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      // The watch, with energy pouring into the portal while it charges and fires.
      ctx.globalCompositeOperation = 'lighter';
      glow(watch.x, watch.y, watch.r * 1.9, WATCH_COLOR, 0.16 + 0.3 * state.spin);
      const feed = Math.max(state.spin, state.portal * (1 - state.emerge * 0.7));
      if (feed > 0.05) {
        for (let i = 0; i < 3; i++) bolt(watch, portal, WATCH_COLOR, 1 + feed * 1.6, feed * (0.4 + Math.random() * 0.6));
      }
      ctx.globalCompositeOperation = 'source-over';
      const size = watch.r * 2.5 * (1 + 0.05 * state.spin);
      const px = Math.round(Math.min(560, size * dpr * 0.85));
      const open = Math.max(state.lift, state.portal);
      if (!lite) {
        place2d(gl.draw(WATCH, px, px, { uTime: time, uSpin: state.spin, uLift: state.lift, uOpen: open }), watch.x, watch.y, size);
      } else {
        // Two saved pictures, shut and open, cross-faded.
        place2d(sprite('shut', WATCH, px, { uSpin: 0, uLift: 0, uOpen: 0 }), watch.x, watch.y, size);
        if (open > 0.01) {
          ctx.globalAlpha = open;
          place2d(sprite('open', WATCH, px, { uSpin: 0, uLift: 0, uOpen: 1 }), watch.x, watch.y, size);
          ctx.globalAlpha = 1;
        }
        // The spinning dial, as a ring of light.
        if (state.spin > 0.02) {
          ctx.setLineDash([watch.r * 0.12, watch.r * 0.1]);
          ctx.lineDashOffset = -time * watch.r * 4;
          ctx.lineWidth = 4;
          ctx.strokeStyle = rgba(WATCH_COLOR, 0.8 * state.spin);
          ctx.beginPath();
          ctx.ellipse(watch.x, watch.y, watch.r * 0.95, watch.r * 0.8, -0.25, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      const beam = Math.max(state.lift, state.portal * 0.5);
      if (beam > 0.05) {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(watch.x, watch.y, watch.x, watch.y - watch.r * 2.4);
        g.addColorStop(0, rgba(WATCH_COLOR, 0.4 * beam));
        g.addColorStop(1, rgba(WATCH_COLOR, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(watch.x - watch.r * 0.18, watch.y);
        ctx.lineTo(watch.x - watch.r * 0.55, watch.y - watch.r * 2.4);
        ctx.lineTo(watch.x + watch.r * 0.55, watch.y - watch.r * 2.4);
        ctx.lineTo(watch.x + watch.r * 0.18, watch.y);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      if (state.shock >= 0) shockwave(state.shock, watch);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      clearIcons();
    },
  };
}
