// Static backdrop (drawn once) and the portal.

import { NOISE } from './common.glsl.js';

export const SKY = NOISE + `
float ridge(float x, float base, float amp, float freq, float seed) {
  float n = fbm(vec3(x * freq, seed, 0.0));
  float jag = 1.0 - abs(fbm(vec3(x * freq * 2.7, seed + 9.0, 0.0)) * 2.0 - 1.0);
  return base + amp * (n - 0.5) * 2.0 + amp * 0.5 * jag * jag;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2((uv.x - 0.5) * uRes.x / uRes.y, uv.y);
  vec3 col = mix(vec3(0.03, 0.09, 0.11), vec3(0.004, 0.006, 0.018), smoothstep(0.2, 0.95, uv.y));
  // Nebula clouds.
  vec3 q = vec3(p * 2.2, 1.0);
  float warp = fbm(q + fbm(q * 1.7) * 1.8);
  col += vec3(0.02, 0.34, 0.3) * pow(smoothstep(0.35, 0.8, warp), 2.0) * smoothstep(0.2, 0.7, uv.y);
  col += vec3(0.28, 0.04, 0.34) * pow(smoothstep(0.42, 0.8, fbm(q * 1.4 + 7.0 + warp)), 2.0) * smoothstep(0.25, 0.9, uv.y);
  col *= 1.0 - 0.6 * smoothstep(0.45, 0.75, fbm(q * 3.0 + 3.0));
  // Stars.
  vec2 cell = floor(gl_FragCoord.xy / 3.0);
  float s = hash(vec3(mod(cell, 289.0), 2.0));
  col += vec3(0.8, 0.9, 1.0) * step(0.996, s) * (0.2 + 3.0 * pow(hash(vec3(mod(cell, 283.0), 5.0)), 6.0)) * (1.0 - length(fract(gl_FragCoord.xy / 3.0) - 0.5));
  // Ringed gas giant, lit from the upper left.
  vec2 c = p - vec2(0.55, 0.76);
  float R = 0.19, r = length(c);
  vec2 rc = mat2(0.94, -0.34, 0.34, 0.94) * c;
  float ringR = length(rc * vec2(1.0, 3.6)) / R;
  float rings = smoothstep(1.35, 1.42, ringR) * smoothstep(2.25, 2.15, ringR) * (0.35 + 0.65 * noise(vec3(ringR * 24.0, 0.0, 0.0)));
  if (r < R) {
    vec3 n = vec3(c / R, sqrt(max(1.0 - r * r / (R * R), 0.0)));
    float band = fbm(vec3(n.x * 1.5, n.y * 9.0 + fbm(n * 4.0) * 1.6, n.z));
    vec3 land = mix(vec3(0.07, 0.12, 0.2), vec3(0.55, 0.42, 0.34), smoothstep(0.3, 0.7, band));
    float lit = smoothstep(-0.15, 0.8, dot(n, normalize(vec3(-0.65, 0.4, 0.55))));
    col = land * lit * 0.85 + vec3(0.002, 0.01, 0.02);
    col += vec3(0.1, 0.45, 0.5) * pow(1.0 - n.z, 3.0) * (0.25 + lit);
  }
  col += vec3(0.1, 0.4, 0.45) * exp(-max(r - R, 0.0) * 45.0) * step(R, r) * 0.45;
  if (r > R || rc.y < 0.0) col = mix(col, vec3(0.5, 0.45, 0.42), rings * 0.6);
  // Three mountain ranges, each hazier the further it is.
  float h1 = ridge(p.x, 0.33, 0.09, 2.1, 1.0), h2 = ridge(p.x, 0.24, 0.08, 2.8, 4.0), h3 = ridge(p.x, 0.13, 0.06, 3.6, 8.0);
  vec3 haze = vec3(0.04, 0.2, 0.2);
  float tex = fbm(vec3(p * 22.0, 0.0));
  if (uv.y < h1) col = mix(vec3(0.03, 0.07, 0.1) * (0.6 + tex), haze, smoothstep(0.12, 0.0, h1 - uv.y) * 0.5 + 0.2) + vec3(0.12, 0.5, 0.45) * smoothstep(0.005, 0.0, h1 - uv.y);
  if (uv.y < h2) col = mix(vec3(0.014, 0.032, 0.048) * (0.5 + tex), haze * 0.7, smoothstep(0.0, 0.14, h2 - uv.y) * 0.6) + vec3(0.08, 0.35, 0.34) * smoothstep(0.004, 0.0, h2 - uv.y);
  if (uv.y < h3) {
    col = vec3(0.012, 0.018, 0.024) * (0.4 + 1.4 * tex);
    // Glowing fissures, drawn in perspective.
    float depth = 0.08 / max(h3 - uv.y + 0.03, 0.001);
    vec3 g = vec3(p.x * depth * 5.0, depth * 5.0, 0.0);
    float crack = smoothstep(0.022, 0.0, abs(fbm(g) - 0.5));
    col += vec3(0.05, 0.75, 0.5) * crack * smoothstep(0.0, 0.05, h3 - uv.y) * (0.3 + noise(g * 0.7));
    col += vec3(0.1, 0.4, 0.35) * smoothstep(0.004, 0.0, h3 - uv.y);
  }
  col += haze * 0.5 * exp(-abs(uv.y - 0.17) * 14.0) * fbm(vec3(p * 5.0, 3.0));
  col *= 1.0 - 0.35 * pow(length((uv - 0.5) * vec2(1.1, 1.0)), 2.0);
  col += (noise(vec3(mod(gl_FragCoord.xy, 256.0) * 1.7, 1.0)) - 0.5) / 200.0;
  o = vec4(pow(max(col, 0.0), vec3(0.62)), 1.0);
}
`;

export const PORTAL = NOISE + `
uniform float uOpen;
uniform vec3 uColor;
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  float r = length(uv) / max(uOpen, 0.001), a = atan(uv.y, uv.x);
  if (r > 1.35) { o = vec4(0.0); return; }
  float swirl = a + 2.2 / (r + 0.25) - uTime * 1.3;
  vec3 q = vec3(cos(swirl) * r * 3.0, sin(swirl) * r * 3.0, uTime * 0.35);
  float n = fbm(q + fbm(q * 2.0));
  float edge = 0.9 + 0.24 * (fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 1.6)) - 0.5);
  float inside = smoothstep(edge + 0.04, edge - 0.06, r);
  float rim = exp(-abs(r - edge) * 16.0);
  vec3 col = uColor * (pow(n, 2.5) * 2.4) * smoothstep(0.05, 0.8, r) * inside;
  col += mix(uColor, vec3(1.0), 0.6) * rim * (0.5 + 1.2 * fbm(q * 3.0));
  float alpha = max(inside * 0.9, rim) * smoothstep(1.35, 1.05, r);
  o = vec4(min(col, 1.0) * alpha, alpha);
}
`;
