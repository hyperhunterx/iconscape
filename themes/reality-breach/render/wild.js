// 2D drawing for the idle chaos: cracks, the eye, and the shatter.

import { rng, glowStroke } from './draw.js';

const TAU = Math.PI * 2;

/** Crack segments with the level (0..1) at which each one appears. */
function growCracks(icons, view) {
  const rand = rng(0.4217);
  const segments = [];
  const branch = (x, y, angle, from, depth) => {
    let at = from;
    for (let i = 0; i < 14 - depth * 4 && at < 1; i++) {
      angle += (rand() - 0.5) * 0.9;
      const len = 18 + rand() * 30;
      const nx = x + Math.cos(angle) * len, ny = y + Math.sin(angle) * len;
      if (icons.some((r) => Math.hypot(r.x + r.w / 2 - nx, r.y + r.h / 2 - ny) < 46)) break;
      at += 0.045;
      segments.push({ x, y, nx, ny, at, width: 2.2 - depth * 0.7 });
      x = nx;
      y = ny;
      if (depth < 2 && rand() < 0.2) branch(x, y, angle + (rand() < 0.5 ? -1 : 1) * (0.6 + rand()), at, depth + 1);
    }
  };
  for (let origin = 0; origin < 5; origin++) {
    const x = view.w * (0.15 + rand() * 0.8), y = view.h * (0.1 + rand() * 0.8);
    for (let i = 0; i < 3; i++) branch(x, y, rand() * TAU, origin * 0.12, 0);
  }
  return segments;
}

function almond(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.bezierCurveTo(x - w * 0.45, y - h * 1.35, x + w * 0.45, y - h * 1.35, x + w, y);
  ctx.bezierCurveTo(x + w * 0.45, y + h * 1.35, x - w * 0.45, y + h * 1.35, x - w, y);
  ctx.closePath();
}

function drawEye(ctx, eye) {
  const { x, y, size: w } = eye, h = w * 0.55 * eye.open;
  ctx.globalAlpha = eye.present;

  const halo = ctx.createRadialGradient(x, y, w * 0.5, x, y, w * 1.5);
  halo.addColorStop(0, 'rgba(255,120,40,0.28)');
  halo.addColorStop(1, 'rgba(120,30,160,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - w * 1.5, y - w * 1.5, w * 3, w * 3);

  // Folds of skin around the lids.
  ctx.strokeStyle = 'rgba(150,100,255,0.3)';
  ctx.lineWidth = 2;
  for (const k of [1.18, 1.38]) {
    almond(ctx, x, y, w * k, w * 0.55 * k * (0.35 + 0.65 * eye.open));
    ctx.stroke();
  }

  if (h > 1) {
    ctx.save();
    almond(ctx, x, y, w, h);
    ctx.clip();
    const white = ctx.createRadialGradient(x, y, 0, x, y, w);
    white.addColorStop(0, '#f3d9a0');
    white.addColorStop(0.7, '#a8561f');
    white.addColorStop(1, '#3a0a1e');
    ctx.fillStyle = white;
    ctx.fillRect(x - w, y - w, w * 2, w * 2);

    const rand = rng(eye.seed);
    ctx.strokeStyle = 'rgba(150,10,30,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      let a = rand() * TAU, px = x + Math.cos(a) * w, py = y + Math.sin(a) * w * 0.55;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let j = 0; j < 4; j++) {
        a += (rand() - 0.5) * 1.2;
        px -= Math.cos(a) * w * 0.12;
        py -= Math.sin(a) * w * 0.08;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    const ix = x + eye.look.x * w * 0.3, iy = y + eye.look.y * w * 0.16, ir = w * 0.4;
    const iris = ctx.createRadialGradient(ix, iy, 0, ix, iy, ir);
    iris.addColorStop(0, '#ffe45c');
    iris.addColorStop(0.55, '#ff6a1a');
    iris.addColorStop(1, '#4a0630');
    ctx.fillStyle = iris;
    ctx.beginPath();
    ctx.arc(ix, iy, ir, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,5,30,0.55)';
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU, inner = ir * (0.3 + rand() * 0.2);
      ctx.moveTo(ix + Math.cos(a) * inner, iy + Math.sin(a) * inner);
      ctx.lineTo(ix + Math.cos(a) * ir * 0.95, iy + Math.sin(a) * ir * 0.95);
    }
    ctx.stroke();
    ctx.fillStyle = '#050007';
    ctx.beginPath();
    ctx.ellipse(ix, iy, ir * (0.13 + 0.05 * Math.sin(eye.seed * 9 + eye.look.x * 3)), ir * 0.82, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(ix - ir * 0.35, iy - ir * 0.4, ir * 0.11, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  almond(ctx, x, y, w, Math.max(0.5, h));
  glowStroke(ctx, '255,140,60', 1.8, eye.present);
  ctx.globalAlpha = 1;
}

/** What is on the other side: painted once per shatter. */
function paintUniverse(canvas, w, h, seed) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d'), rand = rng(seed);
  ctx.fillStyle = '#02040f';
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const cloud = (x, y, r, rgb, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const colours = ['20,160,190', '30,90,220', '20,200,130', '200,40,150'];
  for (let i = 0; i < 40; i++) cloud(rand() * w, rand() * h, 60 + rand() * w * 0.2, colours[i % 4], 0.12);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(230,245,255,${0.2 + rand() * 0.8})`;
    const s = rand() < 0.97 ? 1.2 : 2.8;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  const gx = w * 0.62, gy = h * 0.42;
  cloud(gx, gy, w * 0.12, '255,230,190', 0.8);
  for (let i = 0; i < 2600; i++) {
    const k = rand(), a = k * 9 + (i % 2) * Math.PI + (rand() - 0.5) * 0.7, r = k * w * 0.3;
    ctx.fillStyle = `rgba(170,225,255,${0.8 * (1 - k)})`;
    ctx.fillRect(gx + Math.cos(a) * r, gy + Math.sin(a) * r * 0.45, 2, 2);
  }
}

/** Jittered triangles covering the screen, each with the way it flies from the impact. */
function makeShards(shatter, w, h) {
  const rand = rng(shatter.seed), cols = 9, rows = 6;
  const grid = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const edgeX = i === 0 || i === cols, edgeY = j === 0 || j === rows;
      grid.push({
        x: (i / cols) * w + (edgeX ? 0 : (rand() - 0.5) * (w / cols) * 0.8),
        y: (j / rows) * h + (edgeY ? 0 : (rand() - 0.5) * (h / rows) * 0.8),
      });
    }
  }
  const shards = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = grid[j * (cols + 1) + i], b = grid[j * (cols + 1) + i + 1];
      const c = grid[(j + 1) * (cols + 1) + i], d = grid[(j + 1) * (cols + 1) + i + 1];
      for (const points of rand() < 0.5 ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]]) {
        const cx = (points[0].x + points[1].x + points[2].x) / 3, cy = (points[0].y + points[1].y + points[2].y) / 3;
        const away = Math.atan2(cy - shatter.y, cx - shatter.x), force = 140 + rand() * 520;
        shards.push({
          points, cx, cy,
          dx: Math.cos(away) * force, dy: Math.sin(away) * force + rand() * 160,
          spin: (rand() - 0.5) * 3.5, dist: Math.hypot(cx - shatter.x, cy - shatter.y),
        });
      }
    }
  }
  return shards;
}

export function createWild() {
  const cracks = document.createElement('canvas');
  const snapshot = document.createElement('canvas');
  const universe = document.createElement('canvas');
  let view = { w: 1, h: 1 }, dpr = 1, icons = [];
  let segments = null, drawnLevel = -1, shards = null, born = null;

  const redrawCracks = (level) => {
    cracks.width = Math.round(view.w * dpr);
    cracks.height = Math.round(view.h * dpr);
    const ctx = cracks.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    segments ||= growCracks(icons, view);
    for (const s of segments) {
      if (s.at > level) continue;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.nx, s.ny);
      glowStroke(ctx, '255,125,45', s.width * Math.min(1, 0.4 + (level - s.at) * 2), 0.85);
    }
    drawnLevel = level;
  };

  const invalidate = () => { segments = null; drawnLevel = -1; };

  return {
    resize(next, ratio) { view = next; dpr = ratio; born = null; invalidate(); },
    setIcons(next) { icons = next; invalidate(); },
    /** Beneath the rips: cracks and the eye. */
    under(ctx, time, state) {
      if (state.cracks > 0.01) {
        const level = Math.round(state.cracks * 100) / 100;
        if (level !== drawnLevel) redrawCracks(level);
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 2.2);
        ctx.drawImage(cracks, 0, 0, view.w, view.h);
        ctx.globalAlpha = 1;
      }
      if (state.eye) drawEye(ctx, state.eye);
    },
    /** On top of everything: the screen breaks. `skin` was rendered earlier in this same task. */
    over(ctx, state, skin) {
      const s = state.shatter;
      if (!s) { born = null; return; }
      if (born !== s.born) {
        born = s.born;
        snapshot.width = ctx.canvas.width;
        snapshot.height = ctx.canvas.height;
        const copy = snapshot.getContext('2d');
        copy.drawImage(skin, 0, 0, snapshot.width, snapshot.height);
        copy.drawImage(ctx.canvas, 0, 0);
        paintUniverse(universe, Math.round(view.w), Math.round(view.h), s.seed);
        shards = makeShards(s, view.w, view.h);
      }
      const reach = s.crack * Math.hypot(view.w, view.h);
      if (s.apart > 0) ctx.drawImage(universe, 0, 0, view.w, view.h);
      for (const shard of shards) {
        const [a, b, c] = shard.points;
        if (s.apart > 0) {
          ctx.save();
          ctx.translate(shard.cx + shard.dx * s.apart, shard.cy + shard.dy * s.apart);
          ctx.rotate(shard.spin * s.apart);
          ctx.translate(-shard.cx, -shard.cy);
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        if (s.apart > 0) {
          ctx.save();
          ctx.clip();
          const x = Math.min(a.x, b.x, c.x), y = Math.min(a.y, b.y, c.y);
          const w = Math.max(a.x, b.x, c.x) - x, h = Math.max(a.y, b.y, c.y) - y;
          ctx.drawImage(snapshot, x * dpr, y * dpr, w * dpr, h * dpr, x, y, w, h);
          ctx.restore();
        }
        if (shard.dist < reach) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(190,235,255,0.75)';
          ctx.stroke();
        }
        if (s.apart > 0) ctx.restore();
      }
      if (s.flash > 0) {
        ctx.fillStyle = `rgba(220,240,255,${0.5 * s.flash})`;
        ctx.fillRect(0, 0, view.w, view.h);
      }
    },
  };
}
