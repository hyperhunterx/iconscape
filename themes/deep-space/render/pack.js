export const MAX_BODIES = 24;

const fract = (v) => v - Math.floor(v);

/**
 * Packs bodies into shader uniforms, largest first (so smaller ones draw on top).
 * a[i] = (x, y, r, kind) in canvas px; b[i] = (seed, typeIndex, ringTilt, haze).
 * kind code: 0 planet, 1 moon, 2 horizon, 3 distant.
 */
export function packBodies(bodies, k) {
  const list = bodies.filter((b) => b.r > 0.5).sort((p, q) => q.r - p.r).slice(0, MAX_BODIES);
  const a = new Float32Array(MAX_BODIES * 4), b = new Float32Array(MAX_BODIES * 4);
  const KIND = { planet: 0, moon: 1, horizon: 2, distant: 3 };
  list.forEach((body, i) => {
    const ringed = (body.kind === 'planet' || body.kind === 'distant') && body.r > 140 / (body.kind === 'distant' ? 2 : 1)
      && fract(body.seed * 7.31) > 0.5;
    a.set([body.x * k, body.y * k, body.r * k, KIND[body.kind]], i * 4);
    const type = body.kind === 'horizon' ? (body.seed < 0.5 ? 0 : 2) : Math.min(3, Math.floor(body.seed * 4));
    b.set([body.seed, type, ringed ? 0.25 + fract(body.seed * 3.7) * 0.35 : 0,
      body.kind === 'distant' ? 0.35 : 0], i * 4);
  });
  return { count: list.length, a, b };
}
