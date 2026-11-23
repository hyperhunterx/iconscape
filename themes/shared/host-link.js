/** @typedef {{x:number, y:number, w:number, h:number}} Rect  CSS px */

/** Host sends icon rects in physical px; the page works in CSS px. */
export function parseIconsMessage(msg, dpr) {
  if (!msg || msg.t !== 'icons' || !Array.isArray(msg.r)) return null;
  return msg.r.map(([l, t, r, b]) => ({ x: l / dpr, y: t / dpr, w: (r - l) / dpr, h: (b - t) / dpr }));
}

/** A dense 6×10 block on the left — the shape of the user's real desktop. */
export function sampleIcons(view) {
  const out = [];
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 10; r++) {
      const x = c * 76, y = 4 + r * 84;
      if (x + 75 <= view.w && y + 54 <= view.h) out.push({ x, y, w: 75, h: 54 });
    }
  }
  return out;
}

/** Tells the host the theme cannot run (e.g. no WebGL2), so it can log it and stop retrying. */
export function reportError(message) {
  const msg = JSON.stringify({ t: 'error', msg: String(message) });
  if (window.chrome && window.chrome.webview) window.chrome.webview.postMessage(msg);
  else if (window.parent !== window) window.parent.postMessage(msg, '*');
  console.error(message);
}

/** Wires a theme page to the Windows host (WebView2) or the dev harness (parent iframe). */
export function connectHost({ onIcons, onPause }) {
  const webview = window.chrome && window.chrome.webview;
  const embedded = window.parent !== window;
  const handle = (data) => {
    let msg = data;
    if (typeof data === 'string') { try { msg = JSON.parse(data); } catch { return; } }
    if (!msg) return;
    if (msg.t === 'pause') { onPause(!!msg.v); return; }
    const rects = parseIconsMessage(msg, window.devicePixelRatio || 1);
    if (rects) onIcons(rects);
  };

  if (webview) {
    webview.addEventListener('message', (ev) => handle(ev.data));
    webview.postMessage(JSON.stringify({ t: 'ready' }));
  } else if (embedded) {
    window.addEventListener('message', (ev) => { if (ev.source === window.parent) handle(ev.data); });
    window.parent.postMessage(JSON.stringify({ t: 'ready' }), '*');
  } else {
    setTimeout(() => onIcons(sampleIcons({ w: innerWidth, h: innerHeight })), 300);
  }
}
