export const SPACE_FS = `#version 300 es
precision highp float;
#define MAXB 24
uniform vec2 uRes;
uniform float uTime, uK;
uniform int uCount;
uniform vec4 uA[MAXB];   // x, y, r (canvas px), kind (0 planet, 1 moon, 2 horizon, 3 distant)
uniform vec4 uB[MAXB];   // seed, type (0 gas, 1 rocky, 2 ice, 3 lava), ringTilt, haze
uniform vec3 uSun;       // x, y, r (canvas px)
uniform sampler2D uNebula, uFar, uMid, uNear, uMask;
out vec4 outColor;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p) { return vec3(hash13(p), hash13(p + 17.1), hash13(p + 41.7)); }

float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int o = 0; o < 4; o++) { s += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
float worley(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d = 9.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z);
    d = min(d, length(g + hash33(i + g) - f));
  }
  return d;
}
vec3 hsv(float h, float s, float v) {
  vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return v * mix(vec3(1.0), k, s);
}

vec3 background(vec2 pix) {
  vec2 uv = pix / uRes;
  float s = sin(uTime * 0.05);
  vec3 c = texture(uNebula, uv).rgb;
  c += texture(uFar, uv).rgb;
  c += texture(uMid, uv + vec2(0.004 * s, 0.002 * s)).rgb;
  float tw = 0.75 + 0.25 * sin(uTime * 2.0 + hash12(floor(pix / (8.0 * uK))) * 6.2831);
  c += texture(uNear, uv + vec2(0.009 * s, 0.004 * s)).rgb * tw;
  return c;
}

vec3 surface(int type, vec3 tn, float seed, float fs, vec3 c1, vec3 c2, vec3 c3, out vec3 emissive) {
  emissive = vec3(0.0);
  if (type == 0) {
    float w = fbm3(tn * 2.5 * fs + seed * 31.0) * 1.3;
    float band = 0.5 + 0.5 * sin((tn.y * 7.0 * sqrt(fs) + w) * 3.0);
    vec3 s = mix(c2, c1, band);
    return mix(s, c3, smoothstep(0.55, 0.8, fbm3(tn * 6.0 * fs + seed * 11.0)) * 0.35);
  }
  if (type == 1) {
    vec3 s = mix(c2, c1, fbm3(tn * 4.0 * fs + seed * 7.0));
    float f = worley(tn * 5.0 * fs + seed * 13.0);
    s *= 1.0 - smoothstep(0.32, 0.12, f) * 0.35;
    s += smoothstep(0.28, 0.35, f) * smoothstep(0.45, 0.35, f) * 0.12;
    return s;
  }
  if (type == 2) {
    vec3 s = mix(vec3(0.78, 0.86, 0.93), vec3(0.52, 0.66, 0.82), fbm3(tn * 3.0 * fs + seed * 5.0));
    float crack = smoothstep(0.045, 0.0, abs(noise3(tn * 6.0 * fs + seed * 9.0) - 0.5));
    return mix(s, vec3(0.25, 0.4, 0.62), crack * 0.55);
  }
  vec3 s = vec3(0.09, 0.06, 0.06) + fbm3(tn * 4.0 * fs + seed * 3.0) * vec3(0.14, 0.1, 0.09);
  float ridge = 1.0 - abs(noise3(tn * 5.0 * fs + seed * 3.0) * 2.0 - 1.0);
  emissive = vec3(1.0, 0.42, 0.1) * smoothstep(0.78, 0.93, ridge) * (0.75 + 0.25 * sin(uTime * 1.3 + seed * 20.0)) * 1.3;
  return s;
}

void main() {
  vec2 pix = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  vec2 disp = vec2(0.0);
  for (int i = 0; i < MAXB; i++) {
    if (i >= uCount) break;
    vec2 d = uA[i].xy - pix;
    float dist = max(length(d), 1.0), r = uA[i].z, rl = min(r, 220.0 * uK);
    disp += d / dist * 0.12 * rl * rl / (max(dist - r, 0.0) + rl);
  }
  float dl = length(disp), cap = 40.0 * uK;
  if (dl > cap) disp *= cap / dl;
  vec3 bg = background(pix + disp);
  vec3 col = bg;
  float mask = texture(uMask, pix / uRes).r;

  for (int i = 0; i < MAXB; i++) {
    if (i >= uCount) break;
    vec2 c = uA[i].xy;
    float r = uA[i].z, kind = uA[i].w;
    vec4 B = uB[i];
    float seed = B.x;
    int type = int(B.y + 0.5);
    vec2 q = (pix - c) / r;
    float l = length(q);
    if (l > 2.2) continue;

    float h = fract(seed * 13.7);
    vec3 c1 = hsv(h, 0.45, 0.78), c2 = hsv(h + 0.07, 0.55, 0.42), c3 = hsv(h + 0.5, 0.35, 0.85);
    vec3 atm = type == 3 ? vec3(1.0, 0.45, 0.2) : type == 2 ? vec3(0.6, 0.8, 1.0) : hsv(h + 0.02, 0.5, 1.0);
    vec3 Ld = normalize(vec3(uSun.xy - c, 0.6 * r));
    float litSide = clamp(dot(normalize(q + 1e-5), normalize(Ld.xy + 1e-5)) * 0.5 + 0.6, 0.0, 1.0);

    float ringA = 0.0; bool ringFront = false; vec3 ringCol = vec3(0.0);
    if (B.z > 0.0) {
      float a = seed * 6.2831;
      vec2 rq = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
      float rr = length(vec2(rq.x, rq.y / B.z));
      float band = smoothstep(1.35, 1.42, rr) * smoothstep(2.1, 2.0, rr);
      float grooves = 0.55 + 0.45 * sin(rr * 38.0 + seed * 10.0);
      ringA = band * grooves * 0.6;
      ringCol = mix(c1, c3, 0.5 + 0.5 * sin(rr * 9.0)) * (0.35 + 0.65 * litSide);
      ringFront = rq.y > 0.0;
    }
    if (ringA > 0.0 && !ringFront) col = mix(col, ringCol, ringA);

    if (l >= 1.0 && l < 1.12) {
      vec3 glow = atm * pow(1.0 - (l - 1.0) / 0.12, 2.0) * 0.45 * litSide;
      col += mix(glow, glow * 0.4, B.w);
    }

    if (l < 1.0 + 1.5 / r) {
      float lc = min(l, 1.0);
      vec3 n = vec3(q / max(l, 1e-5) * lc, sqrt(max(0.0, 1.0 - lc * lc)));
      float diff = max(dot(n, Ld), 0.0) * 0.9 + 0.08;
      float ang = uTime * 0.02 * (1.0 + seed);
      vec3 tn = n;
      tn.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * tn.xz;
      float fs = clamp(sqrt(r / (120.0 * uK)), 1.0, 4.0);
      vec3 emissive;
      vec3 lit = surface(type, tn, seed, fs, c1, c2, c3, emissive) * diff;
      lit += atm * exp(-(1.0 - lc) * 8.0) * 0.35 * litSide;
      lit += emissive;
      if (kind < 2.5) {
        float lum = dot(lit, vec3(0.299, 0.587, 0.114));
        lit = mix(lit, vec3(lum), 0.4 * mask);
        lit *= mix(1.0, 0.45, mask);
      }
      lit = mix(lit, bg, B.w);
      col = mix(col, lit, smoothstep(1.0 + 1.5 / r, 1.0 - 1.5 / r, l));
    }

    if (ringA > 0.0 && ringFront) col = mix(col, ringCol * (1.0 - 0.4 * mask), ringA);
  }

  vec2 sd = pix - uSun.xy;
  float d = length(sd), sr = uSun.z;
  float ang = atan(sd.y, sd.x);
  float corona = exp(-d / (sr * 2.2)) * 0.55 * (1.0 + 0.03 * sin(ang * 7.0 + uTime * 0.5));
  float halo = exp(-d / (sr * 9.0)) * 0.12;
  col += vec3(1.0, 0.8, 0.55) * (corona + halo) + vec3(1.0, 0.97, 0.9) * smoothstep(sr, sr * 0.2, d);

  outColor = vec4(1.0 - exp(-col * 1.15), 1.0);
}`;
