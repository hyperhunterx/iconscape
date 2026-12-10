// One WebGL2 canvas, used off screen. Every pass is a full-viewport fragment shader.

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export function createGl() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) throw new Error('WebGL2 not available');
  const cache = new Map();

  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function program(source) {
    let p = cache.get(source);
    if (p) return p;
    const id = gl.createProgram();
    gl.attachShader(id, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(id, shader(gl.FRAGMENT_SHADER, source));
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(id));
    p = { id, uniforms: new Map() };
    cache.set(source, p);
    return p;
  }

  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';

  return {
    /** True when there is no graphics acceleration, so every pass runs on the CPU. */
    software: /basic render|swiftshader|llvmpipe|software/i.test(renderer),
    onLost(fn) { canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fn(); }); },
    /** Draws into the bottom-left w×h pixels. Copy that region out before the next draw. */
    draw(source, w, h, uniforms) {
      if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w);
        canvas.height = Math.max(canvas.height, h);
      }
      const p = program(source);
      gl.useProgram(p.id);
      gl.viewport(0, 0, w, h);
      for (const [name, v] of Object.entries({ uRes: [w, h], ...uniforms })) {
        if (!p.uniforms.has(name)) p.uniforms.set(name, gl.getUniformLocation(p.id, name));
        const loc = p.uniforms.get(name);
        if (loc === null) continue;
        if (typeof v === 'number') gl.uniform1f(loc, v);
        else gl[`uniform${v.length}fv`](loc, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { source: canvas, sx: 0, sy: canvas.height - h, sw: w, sh: h };
    },
  };
}
