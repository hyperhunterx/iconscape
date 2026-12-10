// Four original aliens, each a signed distance field.

import { body } from './common.glsl.js';

// Obsidian mantis with a turning halo of blades.
const MANTIS = body(`
const vec3 RIM = vec3(0.95, 0.2, 0.85);
const vec3 GLOW = vec3(1.0, 0.12, 0.55);
vec2 map(vec3 p) {
  p.y += 0.04 * sin(uTime * 1.6);
  p.xz *= rot(0.22 * sin(uTime * 0.45));
  vec3 q = vec3(abs(p.x), p.y, p.z);
  float chest = ellipsoid(p - vec3(0.0, 0.1, 0.0), vec3(0.34, 0.5, 0.26));
  float belly = ellipsoid(p - vec3(0.0, -0.55, -0.12), vec3(0.24, 0.42, 0.24));
  belly += 0.025 * sin(p.y * 38.0);
  float d = smin(chest, belly, 0.12);
  vec3 h = p - vec3(0.0, 0.76, 0.1);
  float head = max(ellipsoid(h, vec3(0.4, 0.24, 0.22)), -(h.y - 0.1 + abs(h.x) * -0.55));
  head = smin(head, limb(h, vec3(0.0, 0.0, 0.08), vec3(0.0, -0.28, 0.22), 0.13, 0.02), 0.06);
  d = smin(d, head, 0.06);
  d = min(d, limb(q, vec3(0.14, 0.9, 0.02), vec3(0.62, 1.38, -0.15), 0.05, 0.006));
  // Scythe arms.
  vec3 elbow = vec3(0.92, 0.42 + 0.05 * sin(uTime * 2.0), 0.12);
  d = smin(d, limb(q, vec3(0.28, 0.32, 0.0), elbow, 0.12, 0.08), 0.05);
  vec3 s = q;
  s.z = (s.z - 0.12) * 2.6 + 0.12;
  float blade = limb(s, elbow, vec3(0.98, -0.25, 0.4), 0.16, 0.12);
  blade = min(blade, limb(s, vec3(0.98, -0.25, 0.4), vec3(0.55, -0.85, 0.55), 0.12, 0.004));
  d = min(d, blade * 0.45);
  // Hind legs.
  d = min(d, limb(q, vec3(0.18, -0.5, -0.1), vec3(0.66, -0.55, -0.1), 0.09, 0.06));
  d = min(d, limb(q, vec3(0.66, -0.55, -0.1), vec3(0.5, -1.35, 0.1), 0.065, 0.015));
  vec2 res = vec2(d - 0.004 * noise(p * 22.0), 1.0);
  vec3 eye = q - vec3(0.22, 0.8, 0.27);
  eye.xy *= rot(-0.5);
  res = pick(res, ellipsoid(eye, vec3(0.12, 0.045, 0.07)), 2.0);
  res = pick(res, ellipsoid(p - vec3(0.0, 0.14, 0.25), vec3(0.06, 0.17, 0.06)), 2.0);
  vec3 r = p - vec3(0.0, 0.35, -0.45);
  float a = atan(r.y, r.x) - uTime * 0.5, seg = 6.2831853 / 11.0;
  a -= seg * floor(a / seg + 0.5);
  vec3 k = vec3(length(r.xy) * cos(a), length(r.xy) * sin(a), r.z * 3.0);
  res = pick(res, limb(k, vec3(1.05, 0.0, 0.0), vec3(1.42, 0.0, 0.0), 0.09, 0.002) * 0.4, 3.0);
  return res;
}
void material(float id, vec3 p, out vec3 alb, out float rough, out float metal, out vec3 emit) {
  float vein = smoothstep(0.045, 0.0, abs(fbm(p * 3.6) - 0.5));
  emit = vec3(0.0);
  if (id < 1.5) { alb = vec3(0.012, 0.008, 0.02); rough = 0.08; metal = 0.0; emit = GLOW * vein * (0.5 + 0.5 * sin(uTime * 3.0 - p.y * 5.0)); }
  else if (id < 2.5) { alb = vec3(0.2); rough = 0.05; metal = 0.0; emit = vec3(1.9, 0.35, 0.9) * (0.35 + 1.3 * pow(fbm(p * 14.0 + uTime), 2.0)); }
  else { alb = vec3(0.35, 0.25, 0.45); rough = 0.12; metal = 1.0; emit = GLOW * 0.12; }
}
`);

// Storm manta: broad rippling wings, long tail, charged hide.
const MANTA = body(`
const vec3 RIM = vec3(0.2, 0.75, 1.0);
const vec3 GLOW = vec3(0.15, 0.55, 1.0);
vec3 pose(vec3 p) {
  p.y += 0.07 * sin(uTime * 1.3) - 0.1;
  p.yz *= rot(0.95);
  p.xy *= rot(0.12 * sin(uTime * 0.5));
  float x = abs(p.x);
  p.z -= x * x * 0.2 * sin(uTime * 2.2 - x * 1.7) + 0.06 * x;
  return p;
}
vec2 map(vec3 world) {
  vec3 p = pose(world);
  float x = abs(p.x);
  // Wing planform: swept leading edge, scalloped trailing edge, thin toward the tips.
  float lead = 0.62 - x * x * 0.2 - x * 0.12;
  float trail = -0.55 + x * 0.34 + 0.045 * sin(x * 13.0);
  float plan = max(max(p.y - lead, trail - p.y), x - 1.65);
  float thick = 0.15 * max(1.0 - x / 1.7, 0.0) + 0.012;
  float wing = max(plan, abs(p.z) - thick) - 0.012;
  float core = ellipsoid(p - vec3(0.0, 0.05, 0.02), vec3(0.34, 0.6, 0.24));
  float d = smin(wing * 0.6, core, 0.16);
  vec3 q = vec3(x, p.y, p.z);
  d = smin(d, limb(q, vec3(0.17, 0.5, 0.0), vec3(0.3, 0.98, 0.1), 0.1, 0.015), 0.07);
  vec3 tail = p;
  tail.x -= 0.14 * sin(tail.y * 3.5 + uTime * 3.0) * smoothstep(-0.5, -1.2, tail.y);
  d = smin(d, limb(tail, vec3(0.0, -0.4, 0.0), vec3(0.0, -1.7, 0.0), 0.1, 0.008) * 0.8, 0.08);
  d = min(d, limb(p, vec3(0.0, -0.05, 0.2), vec3(0.0, -0.45, 0.42), 0.07, 0.004));
  vec2 res = vec2(d * 0.8, 1.0);
  res = pick(res, sphere(q - vec3(0.17, 0.4, 0.19), 0.065), 2.0);
  res = pick(res, sphere(q - vec3(0.27, 0.28, 0.19), 0.04), 2.0);
  return res;
}
void material(float id, vec3 world, out vec3 alb, out float rough, out float metal, out vec3 emit) {
  vec3 p = pose(world);
  float skin = fbm(p * 9.0);
  metal = 0.0;
  if (id > 1.5) { alb = vec3(0.3); rough = 0.05; emit = vec3(0.9, 1.8, 2.2); return; }
  alb = mix(vec3(0.012, 0.03, 0.07), vec3(0.07, 0.16, 0.22), smoothstep(0.35, 0.75, skin));
  rough = 0.2;
  float stripe = smoothstep(0.07, 0.0, abs(fract(length(p.xy * vec2(1.0, 1.4)) * 3.2 - uTime * 0.7) - 0.5)) * smoothstep(0.2, 0.6, abs(p.x));
  float spark = pow(max(1.0 - abs(noise(p * 6.0 + vec3(0.0, 0.0, uTime * 2.5)) - 0.5) * 14.0, 0.0), 2.0);
  float dots = smoothstep(0.74, 0.8, noise(p * 17.0));
  emit = GLOW * (stripe * 0.9 + spark * 0.8 + dots * 0.7);
}
`);

// Stag colossus: bark and stone, moss on every upward face, amber heart.
const STAG = body(`
const vec3 RIM = vec3(1.0, 0.55, 0.15);
const vec3 GLOW = vec3(1.0, 0.48, 0.06);
vec3 pose(vec3 p) {
  p.xz *= rot(0.2 * sin(uTime * 0.35));
  p.y += 0.015 * sin(uTime * 1.1);
  return p;
}
vec2 map(vec3 world) {
  vec3 p = pose(world);
  vec3 q = vec3(abs(p.x), p.y, p.z);
  float d = ellipsoid(p - vec3(0.0, -0.18, -0.05), vec3(0.62, 0.5, 0.36));
  d = smin(d, ellipsoid(p - vec3(0.0, -0.72, -0.05), vec3(0.32, 0.4, 0.26)), 0.18);
  d = smin(d, sphere(q - vec3(0.66, -0.02, -0.05), 0.3), 0.12);
  d = smin(d, limb(q, vec3(0.78, -0.1, 0.0), vec3(1.05, -0.7, 0.08), 0.22, 0.17), 0.06);
  d = smin(d, limb(q, vec3(1.05, -0.7, 0.08), vec3(0.98, -1.35, 0.3), 0.2, 0.26), 0.06);
  d = smin(d, limb(q, vec3(0.25, -0.9, -0.05), vec3(0.4, -1.5, 0.0), 0.2, 0.14), 0.1);
  // Long skull and muzzle.
  float head = ellipsoid(p - vec3(0.0, 0.4, 0.28), vec3(0.23, 0.27, 0.22));
  head = smin(head, limb(p, vec3(0.0, 0.36, 0.36), vec3(0.0, 0.02, 0.62), 0.15, 0.09), 0.08);
  head = smin(head, limb(q, vec3(0.16, 0.52, 0.2), vec3(0.45, 0.58, 0.1), 0.08, 0.01), 0.04);
  d = smin(d, head, 0.1);
  d -= 0.05 * (fbm(p * vec3(7.0, 2.8, 7.0)) - 0.5) + 0.012 * noise(p * 19.0);
  vec2 res = vec2(d * 0.75, 1.0);
  // Antlers.
  float a = limb(q, vec3(0.13, 0.62, 0.2), vec3(0.45, 0.98, 0.05), 0.075, 0.055);
  a = min(a, limb(q, vec3(0.45, 0.98, 0.05), vec3(0.95, 1.12, -0.05), 0.055, 0.035));
  a = min(a, limb(q, vec3(0.95, 1.12, -0.05), vec3(1.25, 1.5, 0.0), 0.035, 0.006));
  a = min(a, limb(q, vec3(0.45, 0.98, 0.05), vec3(0.42, 1.52, 0.1), 0.042, 0.006));
  a = min(a, limb(q, vec3(0.72, 1.06, 0.0), vec3(0.78, 1.45, 0.18), 0.033, 0.005));
  a = min(a, limb(q, vec3(0.95, 1.12, -0.05), vec3(1.38, 1.14, 0.12), 0.03, 0.005));
  res = pick(res, a - 0.01 * noise(p * 24.0), 2.0);
  res = pick(res, sphere(q - vec3(0.115, 0.43, 0.47), 0.045), 3.0);
  res = pick(res, sphere(p - vec3(0.0, -0.2, 0.26), 0.085 + 0.008 * sin(uTime * 2.4)), 3.0);
  return res;
}
void material(float id, vec3 world, out vec3 alb, out float rough, out float metal, out vec3 emit) {
  vec3 p = pose(world);
  float grain = fbm(p * vec3(16.0, 4.0, 16.0));
  metal = 0.0; emit = vec3(0.0);
  if (id > 2.5) { alb = vec3(0.2, 0.08, 0.0); rough = 0.1; emit = GLOW * (0.4 + 3.0 * pow(fbm(p * 12.0 - uTime * 0.7), 2.0)) * (1.0 + 0.3 * sin(uTime * 2.4)); return; }
  if (id > 1.5) { alb = vec3(0.42, 0.33, 0.2) * (0.5 + grain); rough = 0.45; emit = GLOW * smoothstep(1.2, 1.55, p.y) * 0.8; return; }
  alb = vec3(0.1, 0.055, 0.03) * (0.35 + 1.5 * grain);
  rough = 0.85;
  float moss = smoothstep(0.42, 0.6, fbm(p * 5.0) + p.y * 0.12);
  alb = mix(alb, vec3(0.05, 0.13, 0.018) * (0.5 + 1.4 * noise(p * 40.0)), moss);
  float crack = smoothstep(0.03, 0.0, abs(fbm(p * 2.7 + 4.0) - 0.5));
  emit = GLOW * crack * (0.7 + 0.3 * sin(uTime * 2.4 + p.y * 4.0)) * (1.0 - moss);
}
`);

// Lantern drifter: a glassy bell, a lit organ inside and eight trailing tendrils.
const LANTERN = body(`
const vec3 RIM = vec3(0.35, 1.0, 0.85);
const vec3 GLOW = vec3(0.2, 0.9, 0.75);
vec3 pose(vec3 p) {
  p.y -= 0.12 * sin(uTime * 0.9);
  p.xz *= rot(uTime * 0.18);
  return p;
}
vec2 map(vec3 world) {
  vec3 p = pose(world);
  float beat = sin(uTime * 1.8);
  vec3 h = p - vec3(0.0, 0.52, 0.0);
  float a = atan(h.z, h.x);
  float bell = ellipsoid(h, vec3(0.78 + 0.05 * beat, 0.66 - 0.04 * beat, 0.78 + 0.05 * beat));
  bell += 0.018 * sin(a * 16.0) * smoothstep(0.5, 0.0, h.y);
  bell = max(bell, -ellipsoid(h + vec3(0.0, 0.22, 0.0), vec3(0.7, 0.6, 0.7)));
  bell = max(bell, -(h.y + 0.16 + 0.07 * sin(a * 8.0)));
  vec2 res = vec2(bell * 0.8, 1.0);
  // Eight tendrils, folded into one wedge.
  float seg = 6.2831853 / 8.0, i = floor(a / seg + 0.5), b = a - i * seg;
  vec3 k = vec3(length(h.xz) * cos(b), h.y, length(h.xz) * sin(b));
  float fall = max(-k.y, 0.0);
  k.x -= 0.52 + 0.16 * sin(fall * 3.6 - uTime * 2.0 + i * 1.7) * fall;
  k.z -= 0.1 * sin(fall * 5.0 - uTime * 1.5 + i) * fall;
  float tail = limb(k, vec3(0.0, -0.1, 0.0), vec3(0.0, -1.85 + 0.3 * sin(i * 2.3), 0.0), 0.062, 0.006);
  res = pick(res, tail * 0.6, 3.0);
  float organ = sphere(h - vec3(0.0, 0.08, 0.0), 0.25 + 0.025 * beat) - 0.07 * (noise(p * 9.0 + uTime) - 0.5);
  res = pick(res, organ * 0.8, 2.0);
  res = pick(res, limb(h, vec3(0.0, 0.0, 0.0), vec3(0.1 * sin(uTime), -0.85, 0.0), 0.05, 0.008), 3.0);
  float c = a - (floor(a / seg) + 0.5) * seg;
  vec3 e = vec3(length(h.xz) * cos(c), h.y, length(h.xz) * sin(c));
  res = pick(res, sphere(e - vec3(0.74, -0.02, 0.0), 0.052), 4.0);
  return res;
}
void material(float id, vec3 world, out vec3 alb, out float rough, out float metal, out vec3 emit) {
  vec3 p = pose(world);
  metal = 0.0; rough = 0.08;
  if (id < 1.5) {
    float rib = pow(0.5 + 0.5 * cos(atan(p.z, p.x) * 16.0), 8.0);
    alb = vec3(0.02, 0.09, 0.12);
    emit = GLOW * (rib * 0.35 + 0.5 * smoothstep(0.65, 0.4, p.y) + 0.12 * fbm(p * 7.0 - uTime * 0.4));
    float core = length((world.xy - vec2(0.0, 0.6 + 0.12 * sin(uTime * 0.9))) * vec2(1.0, 1.25));
    emit += vec3(1.5, 0.75, 0.18) * exp(-core * core * 14.0) * (0.35 + 1.1 * fbm(world * 9.0 + uTime * 0.8));
  } else if (id < 2.5) { alb = vec3(0.2, 0.08, 0.02); emit = vec3(1.9, 1.0, 0.25) * (0.6 + fbm(p * 8.0 + uTime)); }
  else if (id < 3.5) { alb = vec3(0.03, 0.12, 0.14); emit = GLOW * (0.15 + 1.1 * pow(0.5 + 0.5 * sin(p.y * 11.0 + uTime * 4.0), 6.0)); }
  else { alb = vec3(0.1); emit = vec3(1.4, 2.0, 1.8); }
}
`);

export const ALIENS = [
  { shader: MANTIS, color: [255, 60, 170] },
  { shader: MANTA, color: [70, 170, 255] },
  { shader: STAG, color: [255, 150, 40] },
  { shader: LANTERN, color: [70, 240, 200] },
];
