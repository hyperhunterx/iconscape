// Pure logic for what happens when nobody moves the icons. No DOM. Times are scene seconds.

export const EYE_LIFE = 20;
export const PRESS_LIFE = 6;
export const SHATTER_LIFE = 8;
const HEAL = 2.5;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ramp = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };

/** The emptiest of some random places, and how much room there is around it. */
export function pickSpot(icons, view, random = Math.random) {
  let best = { x: view.w / 2, y: view.h / 2, room: -1 };
  for (let i = 0; i < 60; i++) {
    const x = view.w * (0.08 + 0.84 * random()), y = view.h * (0.12 + 0.76 * random());
    let room = Math.min(x, view.w - x, y, view.h - y);
    for (const r of icons) room = Math.min(room, Math.hypot(r.x + r.w / 2 - x, r.y + r.h / 2 - y));
    if (room > best.room) best = { x, y, room };
  }
  return best;
}

/** Opens, looks around, blinks twice, goes back to sleep. */
export function eyeState(age) {
  const blink = Math.max(0, ...[7, 12.5].map((at) => 1 - Math.abs(age - at) / 0.18));
  const glance = [[0, 0, 0], [3, -1, 0.1], [5.5, 0.9, -0.3], [9, 0.2, 0.8], [11, -0.7, -0.5], [15, 0, 0]];
  let i = 0;
  while (i < glance.length - 1 && glance[i + 1][0] <= age) i++;
  const [, fromX, fromY] = glance[Math.max(0, i - 1)], [at, x, y] = glance[i];
  const k = ramp(age, at, at + 0.4);
  return {
    open: ramp(age, 0.5, 2.8) * (1 - ramp(age, EYE_LIFE - 2.5, EYE_LIFE)) * (1 - blink),
    present: ramp(age, 0, 1) * (1 - ramp(age, EYE_LIFE - 1, EYE_LIFE)),
    look: { x: fromX + (x - fromX) * k, y: fromY + (y - fromY) * k },
  };
}

/** Cracks race out, the pieces fly apart, another universe shows, then time rewinds. */
export function shatterState(age) {
  return {
    crack: ramp(age, 0, 0.9),
    apart: ramp(age, 0.9, 2.2) * (1 - ramp(age, 6.2, 7.8)),
    flash: Math.max(0, 1 - Math.abs(age - 1) / 0.4),
  };
}

export function createChaos(random = Math.random, speed = 1) {
  const T = {
    crackStart: 60 / speed, crackFull: 180 / speed, eyeAt: 120 / speed, eyeEvery: Math.max(EYE_LIFE + 6, 90 / speed),
    pressEvery: speed > 1 ? 7 : 15, shatterEvery: Math.max(SHATTER_LIFE * 4, 600 / speed),
  };
  let started = false, lastMove = 0, now = 0;
  let eye = null, press = null, shatter = null;
  let nextEye = T.eyeAt, nextPress = T.pressEvery / 2, nextShatter = T.shatterEvery;
  let scar = { level: 0, at: -HEAL };

  const growth = (t) => (started ? clamp01((t - lastMove - T.crackStart) / (T.crackFull - T.crackStart)) : 0);
  const cracks = (t) => Math.max(growth(t), scar.level * (1 - clamp01((t - scar.at) / HEAL)));

  return {
    /** Someone moved a nail: the cracks heal and the eye shuts. */
    disturb(t) {
      scar = { level: cracks(t), at: t };
      started = true;
      lastMove = t;
      nextEye = t + T.eyeAt;
      if (eye && eye.shut === undefined) eye.shut = t;
    },
    update(t, icons, view) {
      now = t;
      if (!started) { started = true; lastMove = t; nextEye = t + T.eyeAt; }
      if (eye && (t - eye.born >= EYE_LIFE || (eye.shut !== undefined && t - eye.shut >= 0.6))) eye = null;
      if (press && t - press.born >= PRESS_LIFE) press = null;
      if (shatter && t - shatter.born >= SHATTER_LIFE) shatter = null;

      if (!eye && t >= nextEye) {
        const spot = pickSpot(icons, view, random);
        eye = { x: spot.x, y: spot.y, size: Math.max(60, Math.min(170, spot.room * 0.9)), born: t, seed: random() };
        nextEye = t + T.eyeEvery;
      }
      if (!press && t >= nextPress) {
        const spot = pickSpot(icons, view, random);
        press = {
          x: spot.x, y: spot.y, size: Math.max(110, Math.min(230, spot.room * 1.3)), born: t,
          kind: random() < 0.5 ? 'hand' : 'face', turn: (random() - 0.5) * 1.1,
        };
        nextPress = t + T.pressEvery;
      }
      if (!shatter && t >= nextShatter) {
        shatter = { born: t, seed: random(), x: view.w * (0.3 + 0.4 * random()), y: view.h * (0.3 + 0.4 * random()) };
        nextShatter = t + T.shatterEvery;
      }
    },
    state() {
      let eyeNow = null;
      if (eye) {
        const s = eyeState(now - eye.born);
        const closing = eye.shut === undefined ? 1 : 1 - clamp01((now - eye.shut) / 0.5);
        eyeNow = { ...eye, ...s, open: s.open * closing, present: s.present * closing };
      }
      let pressNow = null;
      if (press) {
        const age = now - press.born;
        const push = ramp(age, 0, 2) * (1 - ramp(age, PRESS_LIFE - 1.8, PRESS_LIFE));
        pressNow = { ...press, strength: push * (0.9 + 0.1 * Math.sin(age * 7)) };
      }
      return {
        cracks: cracks(now),
        eye: eyeNow,
        press: pressNow,
        shatter: shatter && { ...shatter, age: now - shatter.born, ...shatterState(now - shatter.born) },
      };
    },
  };
}
