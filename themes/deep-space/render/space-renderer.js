import { FULLSCREEN_VS, createProgram, uploadCanvas } from './gl.js';
import { SPACE_FS } from './space.frag.js';
import { bakeBackground } from './background.js';
import { packBodies } from './pack.js';

const TEX = ['uNebula', 'uFar', 'uMid', 'uNear', 'uMask'];

export function createSpaceRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL2 unavailable');
  const prog = createProgram(gl, FULLSCREEN_VS, SPACE_FS);
  const vao = gl.createVertexArray();
  const loc = {};
  for (const n of ['uRes', 'uTime', 'uK', 'uCount', 'uA', 'uB', 'uSun', ...TEX]) loc[n] = gl.getUniformLocation(prog, n);
  const tex = TEX.map(() => gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const maskCanvas = new OffscreenCanvas(1, 1);
  const mg = maskCanvas.getContext('2d');
  let k = 1;

  function setIconMask(rects) {
    const s = 0.25 * k;
    maskCanvas.width = Math.max(1, Math.ceil(canvas.width / 4));
    maskCanvas.height = Math.max(1, Math.ceil(canvas.height / 4));
    mg.fillStyle = '#000';
    mg.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    mg.filter = `blur(${18 * s}px)`;
    mg.fillStyle = '#fff';
    for (const r of rects) mg.fillRect((r.x - 18) * s, (r.y - 18) * s, (r.w + 36) * s, (r.h + 36) * s);
    mg.filter = 'none';
    uploadCanvas(gl, tex[4], maskCanvas, false);
  }

  return {
    /** wPx/hPx: canvas pixels; scale: canvas px per CSS px. */
    resize(wPx, hPx, scale, seed) {
      k = scale;
      canvas.width = wPx;
      canvas.height = hPx;
      gl.viewport(0, 0, wPx, hPx);
      const bg = bakeBackground(wPx, hPx, seed, k);
      uploadCanvas(gl, tex[0], bg.nebula, false);
      uploadCanvas(gl, tex[1], bg.far, true);
      uploadCanvas(gl, tex[2], bg.mid, true);
      uploadCanvas(gl, tex[3], bg.near, true);
    },
    setIconMask,
    render(layout, timeSec) {
      const p = packBodies(layout.bodies, k);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform2f(loc.uRes, canvas.width, canvas.height);
      gl.uniform1f(loc.uTime, timeSec);
      gl.uniform1f(loc.uK, k);
      gl.uniform1i(loc.uCount, p.count);
      gl.uniform4fv(loc.uA, p.a);
      gl.uniform4fv(loc.uB, p.b);
      gl.uniform3f(loc.uSun, layout.sun.x * k, layout.sun.y * k, layout.sun.r * k);
      TEX.forEach((n, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.uniform1i(loc[n], i);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
