export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** Interpolated layout; tBodies/tSun are raw progress in [0,1], eased here. */
export function tweenLayout(from, to, tBodies, tSun) {
  const eb = easeInOutCubic(clamp01(tBodies)), es = easeInOutCubic(clamp01(tSun));
  const old = new Map(from.bodies.map((b) => [b.id, b]));
  const bodies = to.bodies.map((b) => {
    const a = old.get(b.id);
    if (!a) return { ...b, r: b.r * eb };
    return { ...b, x: lerp(a.x, b.x, eb), y: lerp(a.y, b.y, eb), r: lerp(a.r, b.r, eb) };
  });
  const kept = new Set(to.bodies.map((b) => b.id));
  for (const a of from.bodies) if (!kept.has(a.id)) bodies.push({ ...a, r: a.r * (1 - eb), leaving: true });
  return {
    bodies,
    sun: { x: lerp(from.sun.x, to.sun.x, es), y: lerp(from.sun.y, to.sun.y, es), r: lerp(from.sun.r, to.sun.r, es) },
    view: to.view,
  };
}
