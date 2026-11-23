import { enclosingCircle, rectCorners } from './geometry.js';
import { clusterIcons } from './cluster.js';

const EDGE_TOUCH = 8;
const GRID = 24;

function clampRect(r, view) {
  const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y);
  const x1 = Math.min(view.w, r.x + r.w), y1 = Math.min(view.h, r.y + r.h);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

function bbox(rects) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
  }
  return { minX, minY, maxX, maxY };
}

/** Big edge-hugging clusters: centre pushed off-screen so only a gently curved limb shows. */
function horizonCircle(rects, b, view) {
  const edges = [];
  if (b.minX <= EDGE_TOUCH) edges.push({ side: 'left', span: b.maxY - b.minY });
  if (b.maxX >= view.w - EDGE_TOUCH) edges.push({ side: 'right', span: b.maxY - b.minY });
  if (b.minY <= EDGE_TOUCH) edges.push({ side: 'top', span: b.maxX - b.minX });
  if (b.maxY >= view.h - EDGE_TOUCH) edges.push({ side: 'bottom', span: b.maxX - b.minX });
  if (edges.length === 0) return null;
  const { side, span } = edges.reduce((m, e) => (e.span > m.span ? e : m));
  const k = 1.2 * span;
  const midX = (b.minX + b.maxX) / 2, midY = (b.minY + b.maxY) / 2;
  const c = {
    left: { x: b.minX - k, y: midY }, right: { x: b.maxX + k, y: midY },
    top: { x: midX, y: b.minY - k }, bottom: { x: midX, y: b.maxY + k },
  }[side];
  let far = 0;
  for (const r of rects) for (const p of rectCorners(r)) far = Math.max(far, Math.hypot(p.x - c.x, p.y - c.y));
  return { x: c.x, y: c.y, r: far + 48 };
}

function iconBody(rects, view) {
  const circle = enclosingCircle(rects.flatMap(rectCorners));
  if (rects.length <= 2) return { kind: 'moon', ...circle, r: circle.r + 16 };
  const b = bbox(rects);
  if (2 * circle.r > 0.45 * Math.min(view.w, view.h)) {
    const h = horizonCircle(rects, b, view);
    if (h) return { kind: 'horizon', ...h };
  }
  return { kind: 'planet', ...circle, r: circle.r + 28 };
}

/** Best grid point by `score`, searching points at least `margin` from the view edges. */
function bestPoint(view, margin, score) {
  let best = null;
  for (let y = margin; y <= view.h - margin; y += GRID) {
    for (let x = margin; x <= view.w - margin; x += GRID) {
      const s = score(x, y);
      if (!best || s > best.s) best = { x, y, s };
    }
  }
  return best || { x: view.w / 2, y: view.h / 2, s: Math.min(view.w, view.h) / 2 };
}

const edgeDist = (x, y, view) => Math.min(x, y, view.w - x, view.h - y);
const discDist = (x, y, discs) => discs.reduce((m, d) => Math.min(m, Math.hypot(x - d.x, y - d.y) - d.r), Infinity);

/** @returns {import('./geometry.js').Layout} */
export function buildLayout(rects, view) {
  const visible = rects.map((r) => clampRect(r, view)).filter(Boolean);
  const bodies = clusterIcons(visible)
    .map((group) => ({ id: '', seed: 0, icons: group, ...iconBody(group, view) }))
    .sort((a, b) => b.r - a.r);

  const sunSpot = bestPoint(view, 80, (x, y) => Math.min(edgeDist(x, y, view), discDist(x, y, bodies)));
  const sun = { x: sunSpot.x, y: sunSpot.y, r: Math.min(42, Math.max(18, sunSpot.s * 0.18)) };

  const maxR = 0.09 * Math.min(view.w, view.h);
  const distant = [];
  for (let i = 0; i < 3; i++) {
    const avoid = [...bodies, { x: sun.x, y: sun.y, r: sun.r + 120 }, ...distant];
    const spot = bestPoint(view, 40, (x, y) => Math.min(edgeDist(x, y, view), discDist(x, y, avoid)));
    const r = Math.min(spot.s * 0.45, maxR * [1, 0.72, 0.5][i]);
    if (r < 24) break;
    distant.push({ id: '', seed: 0, icons: [], kind: 'distant', x: spot.x, y: spot.y, r });
  }
  return { bodies: [...bodies, ...distant], sun, view: { w: view.w, h: view.h } };
}
