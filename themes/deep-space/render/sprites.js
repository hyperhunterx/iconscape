export const MIN_SPEED = 30, MAX_SPEED = 140;
const ICON_REACH = 80;

/** New velocity: gravity toward bodies, repulsion from nearby icon rects, speed clamped. */
export function steer(p, bodies, icons, dt, gravity = 900) {
  let ax = 0, ay = 0;
  for (const b of bodies) {
    const dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
    const rg = Math.min(b.r, 160);
    const a = (gravity * rg * rg) / Math.max(d2, 1.69 * b.r * b.r);
    ax += (dx / d) * a; ay += (dy / d) * a;
  }
  for (const r of icons) {
    const nx = Math.min(Math.max(p.x, r.x), r.x + r.w), ny = Math.min(Math.max(p.y, r.y), r.y + r.h);
    let dx = p.x - nx, dy = p.y - ny;
    let d = Math.hypot(dx, dy);
    if (d > ICON_REACH) continue;
    if (d < 1e-6) { dx = p.x - (r.x + r.w / 2); dy = p.y - (r.y + r.h / 2); d = Math.hypot(dx, dy) || 1; }
    const a = 60000 / Math.max(d, 8) ** 2;
    ax += (dx / d) * a; ay += (dy / d) * a;
  }
  let vx = p.vx + ax * dt, vy = p.vy + ay * dt;
  const s = Math.hypot(vx, vy);
  if (s < 1e-9) return { vx: MIN_SPEED, vy: 0 };
  const c = Math.min(MAX_SPEED, Math.max(MIN_SPEED, s)) / s;
  return { vx: vx * c, vy: vy * c };
}

const rand = (a, b) => a + Math.random() * (b - a);

export function createSprites(canvas) {
  const g = canvas.getContext('2d');
  let layout = null, icons = [], k = 1, time = 0;
  const comets = [], ships = [], bursts = [], dust = new Map();
  let shooting = null, nextShoot = rand(20, 45);

  const live = () => (layout ? layout.bodies.filter((b) => !b.leaving && b.r > 4) : []);
  const offBy = (x, y) => Math.max(-x, -y, x - layout.view.w, y - layout.view.h);

  function spawnComet() {
    const { w, h } = layout.view, side = Math.floor(rand(0, 4));
    const x = side === 0 ? -40 : side === 1 ? w + 40 : rand(0, w);
    const y = side === 2 ? -40 : side === 3 ? h + 40 : rand(0, h);
    const a = Math.atan2(h / 2 - y, w / 2 - x) + rand(-0.52, 0.52), s = rand(90, 130);
    return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, speed: s, born: time, trail: [] };
  }

  function spawnShip() {
    const { w, h } = layout.view;
    const a = rand(0, Math.PI * 2);
    return { x: rand(w * 0.4, w * 0.9), y: rand(0, h), vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, target: null, phase: rand(0, 6.28), arrived: 0, blink: rand(0, 1.2) };
  }

  function stepShip(s, bodies, dt) {
    if (!s.target || !bodies.includes(s.target) || (s.arrived && time - s.arrived > 6)) {
      const pool = bodies.filter((b) => b.kind !== 'horizon');
      s.target = pool.length ? pool[Math.floor(rand(0, pool.length))] : null;
      s.arrived = 0;
    }
    if (s.target) {
      s.phase += dt * 0.35;
      const tx = s.target.x + Math.cos(s.phase) * s.target.r * 1.6, ty = s.target.y + Math.sin(s.phase) * s.target.r * 1.6;
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy) || 1;
      if (d < 24 && !s.arrived) s.arrived = time;
      s.vx += ((dx / d) * 90 - s.vx) * 1.5 * dt;
      s.vy += ((dy / d) * 90 - s.vy) * 1.5 * dt;
    }
    Object.assign(s, steer(s, [], icons, dt));
    s.x += s.vx * dt; s.y += s.vy * dt;
  }

  function stepDust(bodies, dt) {
    const keep = new Set();
    for (const b of bodies) {
      if (b.kind !== 'planet' && b.kind !== 'horizon') continue;
      keep.add(b.id);
      if (!dust.has(b.id)) {
        dust.set(b.id, Array.from({ length: 40 }, () => ({ a: rand(0, 6.28), rr: rand(1.2, 1.6), lin: rand(6, 14), tilt: rand(0.3, 1) })));
      }
      for (const m of dust.get(b.id)) m.a += (m.lin / (m.rr * b.r)) * dt;
    }
    for (const id of dust.keys()) if (!keep.has(id)) dust.delete(id);
  }

  function stepShooting(dt, bodies) {
    if (shooting) { shooting.t += dt; if (shooting.t > 0.6) shooting = null; return; }
    nextShoot -= dt;
    if (nextShoot > 0) return;
    nextShoot = rand(20, 45);
    let best = null;
    for (let i = 0; i < 20; i++) {
      const x = rand(0, layout.view.w), y = rand(0, layout.view.h);
      const clear = bodies.reduce((m, b) => Math.min(m, Math.hypot(x - b.x, y - b.y) - b.r), Infinity);
      if (!best || clear > best.clear) best = { x, y, clear };
    }
    const a = rand(0.3, 1.2) * (Math.random() < 0.5 ? 1 : -1) + Math.PI / 2;
    shooting = { x: best.x, y: best.y, dx: Math.cos(a), dy: Math.sin(a), t: 0 };
  }

  return {
    burst(x, y, r, inward) {
      const parts = Array.from({ length: 60 }, () => ({ a: rand(0, 6.28), f: rand(0.8, 1.2) }));
      bursts.push({ x, y, r, inward, born: time, parts });
    },

    update(L, ic, dt, t) {
      layout = L; icons = ic; time = t;
      const bodies = live();
      while (comets.length < 3) comets.push(spawnComet());
      while (ships.length < 2) ships.push(spawnShip());
      comets.forEach((c, i) => {
        const v = steer(c, bodies, icons, dt, 220), s = Math.hypot(v.vx, v.vy) || 1;
        c.vx = (v.vx / s) * c.speed; c.vy = (v.vy / s) * c.speed;
        c.x += c.vx * dt; c.y += c.vy * dt;
        c.trail.unshift({ x: c.x, y: c.y });
        if (c.trail.length > 40) c.trail.pop();
        const heading = c.vx * (c.x - L.view.w / 2) + c.vy * (c.y - L.view.h / 2) > 0;
        if ((offBy(c.x, c.y) > 200 && heading) || (time - c.born > 25 && offBy(c.x, c.y) > 0)) comets[i] = spawnComet();
        else if (time - c.born > 40) comets[i] = spawnComet();
      });
      ships.forEach((s) => stepShip(s, bodies, dt));
      stepDust(bodies, dt);
      stepShooting(dt, bodies);
      for (let i = bursts.length - 1; i >= 0; i--) if (time - bursts[i].born > 0.8) bursts.splice(i, 1);
    },

    draw(scale) {
      k = scale;
      const w = Math.round(innerWidth * k), h = Math.round(innerHeight * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!layout) return;
      g.setTransform(k, 0, 0, k, 0, 0);
      g.save();
      g.beginPath();
      g.rect(0, 0, layout.view.w, layout.view.h);
      for (const r of icons) g.rect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
      g.clip('evenodd');
      g.globalCompositeOperation = 'lighter';

      const bodies = new Map(live().map((b) => [b.id, b]));
      g.fillStyle = 'rgba(210,220,255,0.3)';
      for (const [id, motes] of dust) {
        const b = bodies.get(id);
        if (!b) continue;
        for (const m of motes) {
          const x = b.x + Math.cos(m.a) * m.rr * b.r, y = b.y + Math.sin(m.a) * m.rr * b.r * m.tilt;
          g.fillRect(x, y, 1, 1);
        }
      }

      const sun = layout.sun;
      for (const c of comets) {
        for (let i = 1; i < c.trail.length; i++) {
          g.strokeStyle = `rgba(170,200,255,${0.25 * (1 - i / c.trail.length)})`;
          g.lineWidth = 1.2 * (1 - i / c.trail.length) + 0.3;
          g.beginPath(); g.moveTo(c.trail[i - 1].x, c.trail[i - 1].y); g.lineTo(c.trail[i].x, c.trail[i].y); g.stroke();
        }
        const ax = c.x - sun.x, ay = c.y - sun.y, ad = Math.hypot(ax, ay) || 1;
        const len = 30 + 40 * Math.min(1, 300 / ad);
        const grad = g.createLinearGradient(c.x, c.y, c.x + (ax / ad) * len, c.y + (ay / ad) * len);
        grad.addColorStop(0, 'rgba(150,220,255,0.55)'); grad.addColorStop(1, 'rgba(150,220,255,0)');
        g.strokeStyle = grad; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + (ax / ad) * len, c.y + (ay / ad) * len); g.stroke();
        const head = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 5);
        head.addColorStop(0, 'rgba(235,245,255,1)'); head.addColorStop(1, 'rgba(160,210,255,0)');
        g.fillStyle = head; g.beginPath(); g.arc(c.x, c.y, 5, 0, Math.PI * 2); g.fill();
      }

      for (const s of ships) {
        const a = Math.atan2(s.vy, s.vx);
        g.save(); g.translate(s.x, s.y); g.rotate(a);
        g.fillStyle = 'rgba(220,228,240,0.9)';
        g.beginPath(); g.moveTo(3.5, 0); g.lineTo(-2.5, 1.6); g.lineTo(-2.5, -1.6); g.closePath(); g.fill();
        g.fillStyle = 'rgba(120,190,255,0.8)'; g.fillRect(-4, -0.6, 1.5, 1.2);
        if ((time + s.blink) % 1.2 < 0.15) { g.fillStyle = 'rgba(255,60,60,1)'; g.beginPath(); g.arc(-1, 0, 1.3, 0, Math.PI * 2); g.fill(); }
        g.restore();
      }

      if (shooting) {
        const p = shooting.t / 0.6, x = shooting.x + shooting.dx * 160 * p, y = shooting.y + shooting.dy * 160 * p;
        const grad = g.createLinearGradient(x, y, x - shooting.dx * 70, y - shooting.dy * 70);
        grad.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - p)})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = grad; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - shooting.dx * 70, y - shooting.dy * 70); g.stroke();
      }

      for (const b of bursts) {
        const p = Math.min(1, (time - b.born) / 0.8);
        g.fillStyle = `rgba(220,215,255,${0.6 * (1 - Math.abs(p * 2 - 1))})`;
        for (const q of b.parts) {
          const rad = b.r * q.f * (b.inward ? 2 - 1.2 * p : 1 + p);
          const a = q.a + (b.inward ? -1 : 1) * p * 3;
          g.fillRect(b.x + Math.cos(a) * rad, b.y + Math.sin(a) * rad, 1.5, 1.5);
        }
      }
      g.restore();
    },
  };
}
