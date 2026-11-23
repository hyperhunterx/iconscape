/**
 * Shared types (CSS px):
 * @typedef {{x:number, y:number, w:number, h:number}} Rect
 * @typedef {{id:string, kind:'planet'|'moon'|'horizon'|'distant', x:number, y:number, r:number, seed:number, icons:Rect[]}} Body
 * @typedef {{bodies:Body[], sun:{x:number,y:number,r:number}, view:{w:number,h:number}}} Layout
 */

export function rectCorners(r) {
  return [
    { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y },
    { x: r.x, y: r.y + r.h }, { x: r.x + r.w, y: r.y + r.h },
  ];
}

export function distToRect(px, py, r) {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
}

const inside = (c, p) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 1e-7;

function circle2(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: Math.hypot(a.x - b.x, a.y - b.y) / 2 };
}

function circle3(a, b, c) {
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
  const d = 2 * (bx * cy - by * cx);
  if (Math.abs(d) < 1e-12) {
    const pairs = [circle2(a, b), circle2(a, c), circle2(b, c)];
    return pairs.reduce((m, p) => (p.r > m.r ? p : m));
  }
  const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ux = (cy * b2 - by * c2) / d, uy = (bx * c2 - cx * b2) / d;
  return { x: a.x + ux, y: a.y + uy, r: Math.hypot(ux, uy) };
}

/** Smallest circle containing all points (Welzl, iterative, deterministic shuffle). */
export function enclosingCircle(points) {
  if (points.length === 0) return { x: 0, y: 0, r: 0 };
  const p = points.slice();
  for (let i = p.length - 1; i > 0; i--) {
    const j = Math.floor(((Math.sin(i * 99.13) + 1) / 2) * (i + 1)) % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  let c = { x: p[0].x, y: p[0].y, r: 0 };
  for (let i = 1; i < p.length; i++) {
    if (inside(c, p[i])) continue;
    c = { x: p[i].x, y: p[i].y, r: 0 };
    for (let j = 0; j < i; j++) {
      if (inside(c, p[j])) continue;
      c = circle2(p[i], p[j]);
      for (let k = 0; k < j; k++) if (!inside(c, p[k])) c = circle3(p[i], p[j], p[k]);
    }
  }
  return c;
}
