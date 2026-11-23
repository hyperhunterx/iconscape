function rng(seed) {
  let a = Math.floor(seed * 4294967296) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(seed) {
  const N = 256, rand = rng(seed), table = new Float32Array(N * N);
  for (let i = 0; i < table.length; i++) table[i] = rand();
  const at = (x, y) => table[((y & (N - 1)) * N) + (x & (N - 1))];
  const smooth = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), tx = smooth(x - xi), ty = smooth(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  };
  return (x, y, oct = 5) => {
    let s = 0, amp = 0.5, f = 1;
    for (let o = 0; o < oct; o++) { s += amp * noise(x * f, y * f); f *= 2.03; amp *= 0.5; }
    return s;
  };
}

/** Nebula at quarter resolution: dark gradient + three soft, low-saturation gas clouds. */
function bakeNebula(w, h, seed) {
  const cw = Math.max(1, Math.ceil(w / 4)), ch = Math.max(1, Math.ceil(h / 4));
  const cv = new OffscreenCanvas(cw, ch), g = cv.getContext('2d');
  const img = g.createImageData(cw, ch), d = img.data;
  const fbm = valueNoise(seed), s = 4 / 1100;
  const hues = [[0.36, 0.16, 0.58], [0.08, 0.34, 0.46], [0.52, 0.12, 0.36]];
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const v = y / ch;
      let r = 5 + 6 * v, gg = 6 + 4 * v, b = 15 + 16 * v;
      const wx = fbm(x * s * 1.3 + 40, y * s * 1.3, 3) * 2.2;
      hues.forEach((c, i) => {
        const n = fbm(x * s + wx + i * 17.3, y * s + i * 9.1);
        const dens = Math.pow(Math.max(0, n - 0.38) / 0.62, 2.2) * 150;
        r += c[0] * dens; gg += c[1] * dens; b += c[2] * dens;
      });
      const i = (y * cw + x) * 4;
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

function bakeStars(w, h, rand, count, size, bright, glow) {
  const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d');
  const tints = ['255,255,255', '200,220,255', '255,236,210', '210,230,255'];
  for (let i = 0; i < count; i++) {
    const x = rand() * w, y = rand() * h, a = bright * (0.35 + 0.65 * rand());
    const r = size * (0.6 + rand() * 0.8);
    g.fillStyle = `rgba(${tints[Math.floor(rand() * tints.length)]},${a})`;
    if (glow) { g.shadowColor = g.fillStyle; g.shadowBlur = r * 4; }
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return cv;
}

/** Static layers, baked once per size: nebula + far/mid/near stars. Sizes in canvas px. */
export function bakeBackground(w, h, seed, k) {
  const rand = rng(seed + 0.5);
  const area = (w * h) / (1920 * 1080);
  return {
    nebula: bakeNebula(w, h, seed),
    far: bakeStars(w, h, rand, Math.round(1200 * area), 0.55 * k, 0.55, false),
    mid: bakeStars(w, h, rand, Math.round(500 * area), 0.85 * k, 0.8, false),
    near: bakeStars(w, h, rand, Math.round(150 * area), 1.2 * k, 1, true),
  };
}
