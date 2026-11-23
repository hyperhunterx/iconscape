import { sampleIcons } from '../themes/shared/host-link.js';

const params = new URLSearchParams(location.search);
const theme = params.get('theme') || 'deep-space';
const frame = document.getElementById('theme');
const desk = document.getElementById('desk');
const PITCH_X = 76, PITCH_Y = 84, OX = 0, OY = 4, W = 75, H = 54;
const NAMES = ['Projects', 'Photos', 'notes.txt', 'Budget.xlsx', 'Game', 'Music', 'Report.pdf', 'Downloads', 'Chrome', 'Spotify'];

let icons = [];
let paused = false;
let counter = 0;

frame.src = `/themes/${theme}/index.html${params.has('dev') ? '?dev=1' : ''}`;

function post(msg) { frame.contentWindow?.postMessage(JSON.stringify(msg), '*'); }

function sendIcons() {
  const k = devicePixelRatio || 1;
  post({ t: 'icons', r: icons.map(({ x, y }) => [x, y, x + W, y + H].map((v) => Math.round(v * k))) });
}

function render() {
  desk.replaceChildren(...icons.map((ic) => {
    const el = document.createElement('div');
    el.className = 'icon';
    el.style.left = ic.x + 'px';
    el.style.top = ic.y + 'px';
    el.innerHTML = `<i></i><b>${ic.name}</b>`;
    el.addEventListener('pointerdown', (e) => startDrag(e, ic, el));
    return el;
  }));
}

function update() { render(); sendIcons(); }

const snap = (x, y) => ({
  x: Math.max(0, Math.min(innerWidth - W, OX + Math.round((x - OX) / PITCH_X) * PITCH_X)),
  y: Math.max(0, Math.min(innerHeight - H, OY + Math.round((y - OY) / PITCH_Y) * PITCH_Y)),
});

function startDrag(e, ic, el) {
  e.preventDefault();
  el.classList.add('dragging');
  frame.style.pointerEvents = 'none';
  const dx = e.clientX - ic.x, dy = e.clientY - ic.y;
  const move = (ev) => { el.style.left = ev.clientX - dx + 'px'; el.style.top = ev.clientY - dy + 'px'; };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    frame.style.pointerEvents = '';
    Object.assign(ic, snap(ev.clientX - dx, ev.clientY - dy));
    update();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

const named = (r) => ({ x: r.x, y: r.y, name: NAMES[(counter * 7 + Math.floor(counter++ / 10) * 3) % NAMES.length] });
const free = (x, y) => !icons.some((ic) => ic.x === x && ic.y === y);

const layouts = {
  user: () => sampleIcons({ w: innerWidth, h: innerHeight }).map(named),
  empty: () => [],
  scatter: () => {
    const out = [];
    for (let c = 0; c < 8; c++) {
      const base = snap(Math.random() * (innerWidth - 300) + 100, Math.random() * (innerHeight - 250) + 60);
      const n = 1 + Math.floor(Math.random() * 6);
      for (let i = 0; i < n; i++) {
        const p = snap(base.x + (i % 3) * PITCH_X, base.y + Math.floor(i / 3) * PITCH_Y);
        if (!out.some((o) => o.x === p.x && o.y === p.y)) out.push(named(p));
      }
    }
    return out;
  },
};

document.getElementById('bar').addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  if (layouts[act]) icons = layouts[act]();
  if (act === 'add') {
    for (let i = 0; i < 400; i++) {
      const p = snap(Math.random() * innerWidth, Math.random() * innerHeight);
      if (free(p.x, p.y)) { icons.push(named(p)); break; }
    }
  }
  if (act === 'remove') icons.pop();
  if (act === 'pause') {
    paused = !paused;
    e.target.textContent = paused ? 'Resume' : 'Pause';
    post({ t: 'pause', v: paused });
    return;
  }
  update();
});

window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow) return;
  let msg; try { msg = JSON.parse(e.data); } catch { return; }
  if (msg.t === 'ready') { sendIcons(); post({ t: 'pause', v: paused }); }
});

icons = layouts.user();
render();
