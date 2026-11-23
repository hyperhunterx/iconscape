/** FNV-1a of the quantised centre → [0,1). Used when a body has no predecessor. */
export function seedFromCentre(x, y, kind) {
  const s = `${kind}:${Math.round(x / 64)}:${Math.round(y / 64)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 4294967296;
}

function intersectionArea(a, b) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  if (d >= a.r + b.r) return 0;
  const small = Math.min(a.r, b.r), big = Math.max(a.r, b.r);
  if (d <= big - small) return Math.PI * small * small;
  const r1 = a.r * a.r, r2 = b.r * b.r;
  const alpha = Math.acos((d * d + r1 - r2) / (2 * d * a.r));
  const beta = Math.acos((d * d + r2 - r1) / (2 * d * b.r));
  return r1 * (alpha - Math.sin(2 * alpha) / 2) + r2 * (beta - Math.sin(2 * beta) / 2);
}

const group = (kind) => (kind === 'horizon' ? 'planet' : kind);

function matchScore(p, n) {
  if (group(p.kind) !== group(n.kind)) return 0;
  if (n.kind === 'distant') {
    const d = Math.hypot(p.x - n.x, p.y - n.y);
    return d <= 2 * n.r ? 1 / (1 + d) : 0;
  }
  const small = Math.min(p.r, n.r);
  const ratio = small > 0 ? intersectionArea(p, n) / (Math.PI * small * small) : 0;
  return ratio > 0.2 ? ratio : 0;
}

/** Give each new body the id + seed of the old body it best overlaps; unmatched ones get fresh ids. */
export function assignSeeds(prev, next) {
  const pairs = [];
  prev.forEach((p, i) => next.forEach((n, j) => {
    const s = matchScore(p, n);
    if (s > 0) pairs.push({ i, j, s });
  }));
  pairs.sort((a, b) => b.s - a.s);
  const usedPrev = new Set(), out = new Array(next.length);
  for (const { i, j } of pairs) {
    if (usedPrev.has(i) || out[j]) continue;
    usedPrev.add(i);
    out[j] = { ...next[j], id: prev[i].id, seed: prev[i].seed };
  }
  let counter = prev.reduce((m, b) => Math.max(m, Number(String(b.id).slice(1)) || 0), 0);
  return next.map((n, j) => out[j] || { ...n, id: `b${++counter}`, seed: seedFromCentre(n.x, n.y, n.kind) });
}
