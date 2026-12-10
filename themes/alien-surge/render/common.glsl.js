// Shared GLSL: noise, and the raymarcher used by the watch and every alien.

export const NOISE = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
out vec4 o;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
`;

const SDF = `
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float sphere(vec3 p, float r) { return length(p) - r; }
float ellipsoid(vec3 p, vec3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float limb(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(r1, r2, h);
}
float torus(vec3 p, float R, float r) { return length(vec2(length(p.xy) - R, p.z)) - r; }
float disc(vec3 p, float R, float h, float e) {
  vec2 d = vec2(length(p.xy) - R + e, abs(p.z) - h + e);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e;
}
vec2 pick(vec2 a, float d, float id) { return d < a.x ? vec2(d, id) : a; }
`;

// A body supplies map(p) -> (distance, material) and material(...). RIM and GLOW tint the light.
const MARCH = `
vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1, -1);
  const float e = 0.003;
  return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x +
                   k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x);
}
float occlusion(vec3 p, vec3 n) {
  float occ = 0.0, w = 1.0;
  for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i); occ += (h - map(p + n * h).x) * w; w *= 0.7; }
  return clamp(1.0 - 2.2 * occ, 0.0, 1.0);
}
float shadow(vec3 p, vec3 l) {
  float res = 1.0, t = 0.04;
  for (int i = 0; i < 20; i++) {
    float h = map(p + l * t).x;
    res = min(res, 9.0 * h / t);
    t += clamp(h, 0.04, 0.25);
    if (res < 0.01 || t > 2.5) break;
  }
  return clamp(res, 0.0, 1.0);
}
// A studio sky for reflections: bright strip lights make metal and wet shell look real.
vec3 envLight(vec3 r) {
  vec3 col = mix(vec3(0.015, 0.02, 0.03), vec3(0.18, 0.24, 0.34), smoothstep(-0.3, 0.9, r.y));
  col += vec3(1.6, 1.5, 1.35) * pow(max(dot(r, normalize(vec3(-0.5, 0.7, 0.5))), 0.0), 24.0);
  col += RIM * 1.4 * pow(max(dot(r, normalize(vec3(0.9, 0.1, -0.3))), 0.0), 8.0);
  col += GLOW * 0.5 * smoothstep(0.25, 0.0, abs(r.y + 0.45));
  return col;
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 ro = vec3(0.0, 0.0, 5.0);
  vec3 rd = normalize(vec3(uv, -2.8));
  float b = dot(ro, rd), disc2 = b * b - (dot(ro, ro) - 4.4);
  if (disc2 < 0.0) { o = vec4(0.0); return; }
  float t = -b - sqrt(disc2), tmax = -b + sqrt(disc2);
  float id = -1.0, near = 10.0;
  vec3 aura = vec3(0.0);
  for (int i = 0; i < 90; i++) {
    vec3 p = ro + rd * t;
    vec2 h = map(p);
    near = min(near, h.x / t);
    if (h.x < 0.0015) { id = h.y; break; }
    float stride = max(h.x * 0.75, 0.006);
    aura += GLOW * exp(-max(h.x, 0.0) * 14.0) * stride * 0.35;
    t += stride;
    if (t > tmax) break;
  }
  // Fade the aura out before the edge of the bounding sphere.
  aura = min(aura, vec3(0.8)) * smoothstep(1.0, 0.7, length(uv));
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  if (id > 0.0) {
    vec3 p = ro + rd * t, n = normalAt(p), v = -rd;
    vec3 alb, emit; float rough, metal;
    material(id, p, alb, rough, metal, emit);
    vec3 l = normalize(vec3(-0.55, 0.65, 0.55));
    float diff = max(dot(n, l), 0.0) * shadow(p + n * 0.01, l);
    float ao = occlusion(p, n);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 f0 = mix(vec3(0.04), alb, metal);
    vec3 hv = normalize(l + v);
    float spec = pow(max(dot(n, hv), 0.0), mix(200.0, 8.0, rough)) * mix(3.0, 0.3, rough);
    col = alb * (1.0 - metal) * (diff * vec3(1.6, 1.45, 1.3) + 0.16 * ao * mix(vec3(0.3, 0.35, 0.5), vec3(0.8, 0.9, 1.0), n.y * 0.5 + 0.5));
    col += f0 * spec * diff * 2.0;
    col += envLight(reflect(rd, n)) * (f0 + (1.0 - f0) * fres) * ao * (1.0 - rough * 0.8);
    col += RIM * pow(1.0 - max(dot(n, v), 0.0), 2.5) * max(dot(n, normalize(vec3(0.8, 0.2, -0.5))) + 0.4, 0.0) * 1.3;
    col += emit;
    alpha = 1.0;
  } else {
    alpha = smoothstep(0.0022, 0.0, near);
    col = RIM * 0.5;
  }
  col = col / (1.0 + col * 0.45);
  col = pow(col, vec3(0.4545));
  float a = max(alpha, max(aura.r, max(aura.g, aura.b)));
  o = vec4(min(col * alpha + aura, vec3(a)), a);
}
`;

export const body = (source) => NOISE + SDF + source + MARCH;
