function rectGap(a, b) {
  const gx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const gy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.max(gx, gy);
}

function median(values) {
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** Single-linkage grouping: icons join when their gap ≤ 0.6 × median icon cell size. */
export function clusterIcons(rects) {
  if (rects.length === 0) return [];
  const limit = 0.6 * median(rects.map((r) => Math.max(r.w, r.h)));
  const parent = rects.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (rectGap(rects[i], rects[j]) <= limit) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  rects.forEach((r, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(r);
  });
  return [...groups.values()];
}
