// The transformation watch: a gunmetal wrist device with a bronze bezel, iris shutter and crystal core.

import { body } from './common.glsl.js';

export const WATCH = body(`
uniform float uSpin, uLift, uOpen;
const vec3 RIM = vec3(0.15, 0.7, 0.9);
const vec3 GLOW = vec3(0.12, 1.0, 0.72);

vec3 tilt(vec3 p) {
  p.yz *= rot(0.62 + 0.05 * sin(uTime * 0.5));
  p.xz *= rot(-0.32 + 0.12 * sin(uTime * 0.31));
  p.xy *= rot(-0.16);
  return p * 0.92;
}
// Folds q into one of n identical wedges.
void sector(inout vec2 q, float n, float turn) {
  float a = atan(q.y, q.x) + turn, s = 6.2831853 / n;
  a -= s * floor(a / s + 0.5);
  q = length(q) * vec2(cos(a), sin(a));
}
vec2 map(vec3 world) {
  vec3 p = tilt(world);
  // Forearm cuff: a thick band wrapping round behind the dial.
  vec3 s = p - vec3(0.0, 0.0, -0.95);
  float band = length(vec2(length(s.yz) - 0.82, max(abs(s.x) - 0.5, 0.0))) - 0.11;
  band += 0.012 * smoothstep(0.3, 0.7, sin(s.x * 38.0));
  vec2 res = vec2(band * 0.9, 3.0);
  // Housing, with side lugs and buttons.
  float housing = disc(p, 1.0, 0.24, 0.07);
  vec3 q = vec3(abs(p.x), abs(p.y), p.z);
  housing = smin(housing, limb(q, vec3(0.55, 0.62, -0.05), vec3(0.82, 0.92, -0.18), 0.17, 0.12), 0.09);
  housing = max(housing, -torus(p - vec3(0.0, 0.0, 0.25), 1.03, 0.045));
  res = pick(res, housing, 1.0);
  res = pick(res, limb(vec3(q.x, p.y, p.z), vec3(0.98, 0.0, 0.0), vec3(1.2, 0.0, 0.0), 0.13, 0.13), 2.0);
  // Rotating notched bezel.
  vec3 r = p - vec3(0.0, 0.0, 0.25);
  float ring = max(abs(length(r.xy) - 0.76) - 0.14, abs(r.z) - 0.08) - 0.018;
  vec2 g = r.xy;
  sector(g, 24.0, uTime * 0.12 + uSpin * uTime * 5.0);
  ring = max(ring, -(max(abs(g.y) - 0.028, abs(g.x - 0.9) - 0.09)));
  res = pick(res, ring, 2.0);
  // Light tube under the bezel.
  res = pick(res, torus(p - vec3(0.0, 0.0, 0.26), 0.59, 0.028), 4.0);
  // Six iris blades that slide open as the core lifts.
  vec2 w = p.xy * rot(-uSpin * uTime * 3.0 - uOpen * 0.9);
  sector(w, 6.0, 0.0);
  float blade = max(max(w.x - 0.55, (0.04 + uOpen * 0.3) - w.x), abs(w.y) - w.x * 0.56 + 0.012);
  blade = max(blade, abs(p.z - 0.25 - w.x * 0.05) - 0.03) - 0.006;
  res = pick(res, blade * 0.9, 1.0);
  // Faceted crystal core.
  vec3 c = p - vec3(0.0, 0.0, 0.18 + uLift * 0.55);
  c.xy *= rot(uTime * 0.7 + uSpin * uTime * 4.0);
  float gem = (abs(c.x) + abs(c.y) + abs(c.z) * 0.9 - (0.27 + uOpen * 0.07)) * 0.577;
  res = pick(res, gem, 5.0);
  res = pick(res, limb(p, vec3(0.0, 0.0, 0.0), vec3(0.0, 0.0, 0.1 + uLift * 0.5), 0.2, 0.14), 2.0);
  res.x /= 0.92;
  return res;
}
void material(float id, vec3 world, out vec3 alb, out float rough, out float metal, out vec3 emit) {
  vec3 p = tilt(world);
  float scratch = noise(vec3(p.x * 90.0, p.y * 7.0, p.z * 90.0));
  float wear = fbm(p * 7.0);
  float pulse = 0.75 + 0.25 * sin(uTime * 3.0);
  emit = vec3(0.0);
  metal = 1.0;
  if (id < 1.5) { alb = vec3(0.22, 0.24, 0.27) * (0.65 + 0.7 * wear); rough = 0.24 + 0.2 * scratch; }
  else if (id < 2.5) { alb = vec3(0.75, 0.55, 0.3) * (0.6 + 0.6 * wear); rough = 0.18 + 0.25 * scratch; }
  else if (id < 3.5) { alb = vec3(0.025, 0.028, 0.032) * (0.7 + 0.6 * wear); rough = 0.75; metal = 0.0; }
  else if (id < 4.5) { alb = vec3(0.05); rough = 0.1; emit = GLOW * (1.3 + uSpin * 2.0) * pulse; }
  else {
    alb = vec3(0.02, 0.2, 0.15); rough = 0.05; metal = 0.0;
    emit = GLOW * (0.35 + 1.6 * pow(fbm(p * 6.0 + uTime * 0.6), 2.0) + uSpin * 1.5) * pulse;
  }
  // Etched ticks round the housing face.
  float rad = length(p.xy);
  if (id < 1.5 && rad > 0.91 && rad < 0.97) emit += GLOW * 0.9 * step(0.8, sin(atan(p.y, p.x) * 36.0)) * step(0.2, p.z);
}
`);
