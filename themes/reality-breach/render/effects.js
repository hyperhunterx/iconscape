// 2D layer: nail glows, rips, tentacles, stitches.

const TAU = Math.PI * 2;
const RADIUS = 80;

function rng(seed) {
  let s = Math.floor(seed * 4294967296) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Jagged wound, longer along one axis. Returns points for a given openness. */
function wound(tear) {
  const rand = rng(tear.seed);
  const axis = rand() * Math.PI;
  const jag = Array.from({ length: 26 }, (_, i) => (i % 2 ? 0.55 + rand() * 0.2 : 0.85 + rand() * 0.45));
  const point = (along, across, open) => ({
    x: tear.x + Math.cos(axis) * along - Math.sin(axis) * across * open,
    y: tear.y + Math.sin(axis) * along + Math.cos(axis) * across * open,
  });
  return {
    point,
    outline(open) {
      const length = RADIUS * (0.55 + 0.45 * Math.min(1, open * 2));
      return jag.map((j, i) => {
        const a = (i / jag.length) * TAU;
        return point(Math.cos(a) * length * j * 1.15, Math.sin(a) * RADIUS * 0.75 * j, open);
      });
    },
  };
}

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

function glowStroke(ctx, rgb, width, alpha) {
  for (const [w, a] of [[width * 6, 0.12], [width * 3, 0.25], [width, 1]]) {
    ctx.lineWidth = w;
    ctx.strokeStyle = `rgba(${rgb},${a * alpha})`;
    ctx.stroke();
  }
}

function blast(ctx, tear) {
  if (tear.flash <= 0) return;
  const rand = rng(tear.seed + 0.37);
  const grow = Math.min(1, tear.age * 3);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const a = rand() * TAU + tear.age * 0.25, half = 0.015 + rand() * 0.05;
    const len = (140 + rand() * 260) * grow;
    const g = ctx.createRadialGradient(tear.x, tear.y, 0, tear.x, tear.y, len);
    g.addColorStop(0, `rgba(255,225,180,${0.75 * tear.flash})`);
    g.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tear.x, tear.y);
    ctx.arc(tear.x, tear.y, len, a - half, a + half);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function hole(ctx, tear, shape) {
  if (tear.open <= 0.01) return;
  const points = shape.outline(tear.open);

  // Peeled flaps of skin around the edge.
  ctx.fillStyle = '#0b0714';
  ctx.strokeStyle = 'rgba(150,100,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < points.length; i += 2) {
    const p = points[i], q = points[(i + 2) % points.length];
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(mx + (mx - tear.x) * 0.5 * tear.open, my + (my - tear.y) * 0.5 * tear.open);
    ctx.lineTo(q.x, q.y);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  trace(ctx, points);
  ctx.clip();
  const g = ctx.createRadialGradient(tear.x, tear.y, 0, tear.x, tear.y, RADIUS * 1.2);
  g.addColorStop(0, '#fff4d6');
  g.addColorStop(0.18, '#ff9a2e');
  g.addColorStop(0.45, '#a3185f');
  g.addColorStop(0.75, '#2a0b52');
  g.addColorStop(1, '#05020f');
  ctx.fillStyle = g;
  ctx.fillRect(tear.x - 160, tear.y - 160, 320, 320);
  // The other side: stars falling inward.
  const rand = rng(tear.seed + 0.71);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) {
    const fall = 1 - ((rand() + tear.age * (0.15 + rand() * 0.25)) % 1);
    const a = rand() * TAU + (1 - fall) * 3;
    ctx.globalAlpha = fall;
    ctx.fillRect(tear.x + Math.cos(a) * fall * RADIUS, tear.y + Math.sin(a) * fall * RADIUS, 2, 2);
  }
  ctx.restore();

  trace(ctx, points);
  glowStroke(ctx, '255,150,60', 2, Math.min(1, tear.open));
}

function tentacle(ctx, tear, angle, index) {
  if (tear.reach <= 0.01) return;
  const steps = 22, length = (150 + ((index * 41) % 70)) * tear.reach;
  const spine = [{ x: tear.x, y: tear.y }];
  let a = angle;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    a = angle + Math.sin(k * 5 - tear.age * 5 + index * 2.1) * 0.75 * k + k * k * (index % 2 ? 1.5 : -1.5);
    spine.push({ x: spine[i - 1].x + Math.cos(a) * (length / steps), y: spine[i - 1].y + Math.sin(a) * (length / steps) });
  }
  const side = (s) => spine.map((p, i) => {
    const q = spine[Math.min(i + 1, steps)], o = spine[Math.max(i - 1, 0)];
    const dir = Math.atan2(q.y - o.y, q.x - o.x) + Math.PI / 2;
    const w = 15 * (1 - i / steps) ** 0.8 + 0.5;
    return { x: p.x + Math.cos(dir) * w * s, y: p.y + Math.sin(dir) * w * s };
  });
  const left = side(1), right = side(-1);
  trace(ctx, [...left, ...right.reverse()]);
  ctx.fillStyle = '#1c0b2e';
  ctx.fill();
  glowStroke(ctx, '190,90,255', 1.2, Math.min(1, tear.reach * 2));
  ctx.fillStyle = 'rgba(255,150,90,0.85)';
  for (let i = 3; i < steps - 2; i += 2) {
    ctx.beginPath();
    ctx.arc((spine[i].x + left[i].x) / 2, (spine[i].y + left[i].y) / 2, 3.4 * (1 - i / steps) + 0.6, 0, TAU);
    ctx.fill();
  }
}

function stitches(ctx, tear, shape) {
  if (tear.scar <= 0.01 || tear.stitch <= 0) return;
  const count = 7, done = tear.stitch * count;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count && i < done; i++) {
    const part = Math.min(1, done - i);
    const along = (i / (count - 1) - 0.5) * RADIUS * 1.7;
    const half = 12 + 30 * Math.sin(((i + 0.5) / count) * Math.PI) * Math.max(0.15, tear.open);
    const from = shape.point(along - 9, -half, 1), to = shape.point(along + 9, half, 1);
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part);
  }
  const a = shape.point(-RADIUS * 0.95, 0, 1), b = shape.point(-RADIUS * 0.95 + RADIUS * 1.9 * tear.stitch, 0, 1);
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  glowStroke(ctx, '255,226,150', 1.6, tear.scar);
}

/** A nail driven back in: shockwave and short threads. */
function slam(ctx, s) {
  const k = s.age / 1.4, fade = (1 - k) ** 2, rand = rng(s.seed);
  ctx.beginPath();
  ctx.arc(s.x, s.y, 20 + 130 * Math.sqrt(k), 0, TAU);
  glowStroke(ctx, '170,130,255', 2.5, fade);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * TAU + rand(), x = s.x + Math.cos(a) * 34, y = s.y + Math.sin(a) * 34;
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      a += (rand() - 0.5) * 1.1;
      x += Math.cos(a) * 14 * Math.min(1, s.age * 6);
      y += Math.sin(a) * 14 * Math.min(1, s.age * 6);
      ctx.lineTo(x, y);
    }
  }
  glowStroke(ctx, '255,170,80', 1.4, fade);
}

export function createEffects(canvas) {
  const ctx = canvas.getContext('2d');
  const nails = document.createElement('canvas');
  const nctx = nails.getContext('2d');
  let view = { w: 1, h: 1 }, dpr = 1;

  return {
    resize(next, ratio) {
      view = next;
      dpr = ratio;
      for (const c of [canvas, nails]) {
        c.width = Math.max(1, Math.round(next.w * ratio));
        c.height = Math.max(1, Math.round(next.h * ratio));
      }
    },
    /** The glow around each nail is drawn once and reused. */
    setIcons(icons) {
      nctx.setTransform(1, 0, 0, 1, 0, 0);
      nctx.clearRect(0, 0, nails.width, nails.height);
      nctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const r of icons) {
        const x = r.x + r.w / 2, y = r.y + r.h / 2;
        const g = nctx.createRadialGradient(x, y, 24, x, y, 52);
        g.addColorStop(0, 'rgba(150,90,255,0)');
        g.addColorStop(0.45, 'rgba(150,90,255,0.16)');
        g.addColorStop(1, 'rgba(150,90,255,0)');
        nctx.fillStyle = g;
        nctx.fillRect(x - 52, y - 52, 104, 104);
      }
    },
    draw(time, tears, slams) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 1.4);
      ctx.drawImage(nails, 0, 0);
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      for (const tear of tears) {
        const shape = wound(tear);
        blast(ctx, tear);
        hole(ctx, tear, shape);
        tear.angles.forEach((angle, i) => tentacle(ctx, tear, angle, i));
        stitches(ctx, tear, shape);
      }
      for (const s of slams) slam(ctx, s);
    },
  };
}
