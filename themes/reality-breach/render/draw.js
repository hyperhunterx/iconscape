// Small helpers shared by the 2D layers.

export function rng(seed) {
  let s = Math.floor(seed * 4294967296) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function glowStroke(ctx, rgb, width, alpha) {
  for (const [w, a] of [[width * 6, 0.12], [width * 3, 0.25], [width, 1]]) {
    ctx.lineWidth = w;
    ctx.strokeStyle = `rgba(${rgb},${a * alpha})`;
    ctx.stroke();
  }
}
