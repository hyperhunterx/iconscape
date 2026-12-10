// The black skin: a lit height field with something huge sliding underneath.

const SCALE = 0.5;      // the skin is soft, so half resolution is enough
const MASK_SCALE = 0.25;
const SEGMENTS = 8;

const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform vec2 u_view, u_pixels;
uniform float u_time;
uniform sampler2D u_mask;
uniform vec3 u_body[${SEGMENTS}];
uniform vec4 u_tear[4];
uniform sampler2D u_shapes;   // red = hand, green = face
uniform vec4 u_press;         // x, y, size, strength
uniform vec2 u_pressInfo;     // 0 hand / 1 face, rotation
out vec4 colour;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
float creature(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < ${SEGMENTS}; i++) {
    vec2 d = (p - u_body[i].xy) / u_body[i].z;
    float s = exp(-dot(d, d) * 1.6) * u_body[i].z * 0.0055;
    h += s * s * s * s;   // soft maximum: segments melt together without a hard seam
  }
  return pow(h, 0.25) * 100.0;
}
float press(vec2 p) {
  if (u_press.w <= 0.0) return 0.0;
  float c = cos(u_pressInfo.y), s = sin(u_pressInfo.y);
  vec2 q = mat2(c, -s, s, c) * (p - u_press.xy) / u_press.z + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  vec2 t = texture(u_shapes, q).rg;
  return mix(t.r, t.g, u_pressInfo.x) * u_press.w;
}
float height(vec2 p) {
  vec3 m = texture(u_mask, p / u_view).rgb;
  float breath = 1.0 + 0.12 * sin(u_time * 0.9);
  float h = fbm(p / 240.0 + vec2(u_time * 0.025, -u_time * 0.017)) * 70.0 * breath;
  h += creature(p) * breath;
  h += press(p) * 58.0;
  h *= 1.0 - 0.75 * m.r;
  h += m.b * 9.0 - m.g * 22.0;
  for (int i = 0; i < 4; i++) {
    float d = distance(p, u_tear[i].xy);
    float o = u_tear[i].z;
    h += o * (26.0 * exp(-pow((d - 90.0) / 35.0, 2.0)) + 5.0 * sin(d * 0.11 - u_time * 14.0) * exp(-d / 170.0));
  }
  return h;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_pixels.y - gl_FragCoord.y) * u_view / u_pixels;
  float calm = texture(u_mask, p / u_view).r;
  float h = height(p);
  vec3 n = normalize(vec3(h - height(p + vec2(3.0, 0.0)), h - height(p + vec2(0.0, 3.0)), 3.0));

  vec3 light = normalize(vec3(-0.55, -0.65, 0.52));
  float diffuse = max(dot(n, light), 0.0);
  float gloss = pow(max(dot(reflect(-light, n), vec3(0, 0, 1)), 0.0), 18.0);
  vec3 back = normalize(vec3(0.7, 0.5, 0.45));
  float rim = pow(max(dot(n, back), 0.0), 6.0);

  vec3 c = vec3(0.010, 0.007, 0.020);
  c += vec3(0.055, 0.032, 0.105) * diffuse;
  c += vec3(0.34, 0.24, 0.62) * gloss * 0.55;
  c += vec3(0.45, 0.13, 0.05) * rim * 0.45;

  // Where the creature stretches the skin thin, hot light and veins show through.
  float thin = smoothstep(18.0, 75.0, creature(p));
  vec2 warp = vec2(fbm(p / 90.0), fbm(p / 90.0 + 31.0)) * 3.0;
  float vein = pow(1.0 - abs(2.0 * fbm(p / 75.0 + warp) - 1.0), 14.0);
  float beat = 0.65 + 0.35 * pow(0.5 + 0.5 * sin(u_time * 2.2), 4.0);
  c += vec3(1.0, 0.36, 0.08) * thin * (0.10 + 0.75 * vein) * beat;
  c += vec3(0.36, 0.14, 0.75) * vein * (1.0 - thin) * 0.20 * beat;

  c += (vec3(0.30, 0.10, 0.42) + vec3(0.25, 0.14, 0.05) * diffuse) * press(p) * 0.45 * (0.35 + diffuse);

  for (int i = 0; i < 4; i++) {
    float d = distance(p, u_tear[i].xy);
    c += vec3(1.0, 0.42, 0.14) * u_tear[i].w * exp(-d / 190.0) * (0.4 + 0.6 * diffuse);
  }

  c *= 1.0 - 0.55 * calm;
  c *= 1.0 - 0.35 * pow(length(p / u_view - 0.5) * 1.35, 2.0);
  colour = vec4(c + (hash(p + fract(u_time)) - 0.5) / 255.0, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

/** A slow serpentine path; each segment follows the one in front. */
function bodyAt(t, view) {
  const out = new Float32Array(SEGMENTS * 3);
  const girth = Math.min(view.w, view.h) * 0.17;
  for (let i = 0; i < SEGMENTS; i++) {
    const u = (t - i * 0.85) * 0.11;
    out[i * 3] = view.w * (0.55 + 0.36 * Math.sin(u) + 0.07 * Math.sin(u * 3.7));
    out[i * 3 + 1] = view.h * (0.5 + 0.30 * Math.sin(u * 1.63 + 1.2) + 0.07 * Math.cos(u * 4.1));
    out[i * 3 + 2] = girth * (i === 0 ? 1.15 : 1 - i * 0.085);
  }
  return out;
}

/** A hand and a face as soft height maps, drawn once. */
function pressShapes() {
  const size = 256;
  const layer = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    g.filter = 'blur(4px)';
    draw(g);
    return c;
  };
  const oval = (g, x, y, rx, ry, shade, turn = 0) => {
    g.fillStyle = shade;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    g.fill();
  };
  const hand = layer((g) => {
    g.strokeStyle = '#d00';
    g.lineCap = 'round';
    for (const [x1, y1, x2, y2, w] of [[98, 150, 40, 120, 26], [105, 135, 82, 44, 22], [126, 130, 126, 26, 23],
      [147, 135, 170, 46, 22], [160, 152, 214, 92, 19]]) {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    oval(g, 128, 168, 48, 52, '#f00');
  });
  const face = layer((g) => {
    oval(g, 128, 128, 72, 100, '#090');
    oval(g, 128, 92, 62, 18, '#0c0');           // brow
    oval(g, 99, 112, 20, 13, '#030', 0.2);      // eye sockets
    oval(g, 157, 112, 20, 13, '#030', -0.2);
    oval(g, 128, 134, 11, 34, '#0f0');          // nose
    oval(g, 128, 186, 27, 25, '#0d0');          // lips
    oval(g, 128, 187, 17, 17, '#010');          // screaming mouth
  });
  hand.getContext('2d').globalCompositeOperation = 'lighter';
  hand.getContext('2d').drawImage(face, 0, 0);
  return hand;
}

export function createSkin(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('WebGL2 is not available');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VS));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const at = Object.fromEntries(['u_view', 'u_pixels', 'u_time', 'u_body', 'u_tear', 'u_mask', 'u_shapes', 'u_press', 'u_pressInfo']
    .map((n) => [n, gl.getUniformLocation(program, n)]));
  const makeTexture = (unit) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  };
  makeTexture(1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pressShapes());
  makeTexture(0);   // unit 0 stays active: setIcons uploads the mask into it
  gl.uniform1i(at.u_mask, 0);
  gl.uniform1i(at.u_shapes, 1);

  const mask = document.createElement('canvas');
  const ctx = mask.getContext('2d');
  const tearData = new Float32Array(16);
  let view = { w: 1, h: 1 };

  /** red = calm area behind icons, green = dimple under each nail, blue = creases pulled toward it. */
  function setIcons(icons) {
    mask.width = Math.max(1, Math.round(view.w * MASK_SCALE));
    mask.height = Math.max(1, Math.round(view.h * MASK_SCALE));
    ctx.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.globalCompositeOperation = 'lighter';

    ctx.filter = 'blur(5px)';
    ctx.fillStyle = '#f00';
    ctx.beginPath();
    for (const r of icons) ctx.rect(r.x - 10, r.y - 8, r.w + 20, r.h + 16);
    ctx.fill();

    ctx.filter = 'none';
    for (const r of icons) {
      const x = r.x + r.w / 2, y = r.y + r.h / 2;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 62);
      g.addColorStop(0, 'rgba(0,255,0,0.8)');
      g.addColorStop(1, 'rgba(0,255,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 62, y - 62, 124, 124);
    }

    ctx.filter = 'blur(1px)';
    ctx.strokeStyle = 'rgba(0,0,255,0.55)';
    ctx.lineWidth = 7;
    const centres = icons.map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }));
    centres.forEach((c, i) => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + i * 1.7;
        const len = 85 + ((i * 37 + k * 53) % 60);
        const end = { x: c.x + Math.cos(a) * len, y: c.y + Math.sin(a) * len };
        if (centres.some((o, j) => j !== i && Math.hypot(o.x - end.x, o.y - end.y) < 75)) continue;
        ctx.beginPath();
        ctx.moveTo(c.x + Math.cos(a) * 34, c.y + Math.sin(a) * 34);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      }
    });
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
  }

  return {
    setIcons,
    resize(next, dpr) {
      view = next;
      canvas.width = Math.max(1, Math.round(next.w * dpr * SCALE));
      canvas.height = Math.max(1, Math.round(next.h * dpr * SCALE));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    render(time, tears, press) {
      gl.uniform4f(at.u_press, press?.x ?? 0, press?.y ?? 0, press?.size ?? 1, press?.strength ?? 0);
      gl.uniform2f(at.u_pressInfo, press?.kind === 'face' ? 1 : 0, press?.turn ?? 0);
      tearData.fill(0);
      tears.forEach((t, i) => tearData.set([t.x, t.y, Math.max(0, t.open), t.flash], i * 4));
      gl.uniform2f(at.u_view, view.w, view.h);
      gl.uniform2f(at.u_pixels, canvas.width, canvas.height);
      gl.uniform1f(at.u_time, time);
      gl.uniform3fv(at.u_body, bodyAt(time, view));
      gl.uniform4fv(at.u_tear, tearData);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
