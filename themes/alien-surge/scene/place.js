// Pure logic: where the watch and the portal go, and how energy arcs dodge icons. No DOM.

const MIN_R = 70;

/** Distance from a point to the nearest icon rect (0 when inside one). */
export function clearance(x, y, icons) {
  let best = Infinity;
  for (const r of icons) {
    const dx = Math.max(r.x - x, 0, x - r.x - r.w);
    const dy = Math.max(r.y - y, 0, y - r.y - r.h);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

/** The roomiest circle, leaning towards a preferred spot. */
function spot(icons, view, prefer, maxR, avoid) {
  let best = null;
  const step = Math.max(24, Math.min(view.w, view.h) / 24);
  for (let y = step; y < view.h; y += step) {
    for (let x = step; x < view.w; x += step) {
      // Circles may bleed a little past the screen edge, but not by much.
      let r = Math.min(maxR, clearance(x, y, icons), 1.15 * Math.min(x, y, view.w - x, view.h - y));
      if (avoid) r = Math.min(r, Math.hypot(x - avoid.x, y - avoid.y) - avoid.r);
      const away = Math.hypot(x - prefer.x * view.w, y - prefer.y * view.h);
      const score = r - away * 0.12;
      if (!best || score > best.score) best = { x, y, r, score };
    }
  }
  return { x: best.x, y: best.y, r: Math.max(MIN_R, best.r) };
}

export function placeScene(icons, view) {
  const size = Math.min(view.w, view.h);
  const portal = spot(icons, view, { x: 0.52, y: 0.43 }, size * 0.36);
  const watch = spot(icons, view, { x: 0.82, y: 0.72 }, size * 0.24, portal);
  return { portal, watch };
}

/** Jagged line from a to b that bows towards whichever side crosses fewer icons. */
export function boltPath(a, b, icons, random, segments = 18) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const at = (k, bow) => ({
    x: a.x + dx * k + nx * bow * Math.sin(Math.PI * k),
    y: a.y + dy * k + ny * bow * Math.sin(Math.PI * k),
  });
  let bow = 0, bestCost = Infinity;
  for (const f of [0.18, -0.18, 0.38, -0.38]) {
    let cost = Math.abs(f);
    for (let i = 1; i < segments; i++) {
      const p = at(i / segments, f * len);
      if (clearance(p.x, p.y, icons) < 12) cost += 1;
    }
    if (cost < bestCost) { bestCost = cost; bow = f * len; }
  }
  return Array.from({ length: segments + 1 }, (_, i) => {
    const p = at(i / segments, bow);
    const jitter = i === 0 || i === segments ? 0 : (random() - 0.5) * len * 0.06;
    return { x: p.x + nx * jitter, y: p.y + ny * jitter };
  });
}
