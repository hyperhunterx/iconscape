// Pure logic: the transformation timeline. No DOM.

export const ALIEN_COUNT = 4;
export const CHARGE = 3;   // dial spins up
export const RISE = 1.2;   // core lifts, then slams
export const SHOW = 14;    // from the slam until the portal has closed
const ACTIVE = CHARGE + RISE + SHOW;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const ramp = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };

/** What is happening `age` seconds into one transformation. */
export function phaseState(age) {
  const slam = CHARGE + RISE;
  const since = age - slam;
  return {
    spin: ramp(age, 0, CHARGE) * (1 - ramp(age, slam, slam + 0.6)),
    lift: ramp(age, CHARGE - 0.2, slam - 0.25) * (1 - ramp(age, slam - 0.2, slam)),
    shock: since >= 0 && since < 1.8 ? since : -1,
    portal: ramp(since, 0, 1.1) * (1 - ramp(since, SHOW - 1.6, SHOW)),
    emerge: ramp(since, 0.5, 2.4) * (1 - ramp(since, SHOW - 2.8, SHOW - 1.2)),
  };
}

/** `idle` is the quiet gap between transformations. The first one starts almost at once. */
export function createCycle(idle = 14) {
  let start = 1, index = 0;
  const advance = (now) => {
    while (now >= start + ACTIVE) {
      start += ACTIVE + idle;
      index = (index + 1) % ALIEN_COUNT;
    }
  };
  return {
    /** Someone moved an icon: do not make them wait. */
    trigger(now) {
      advance(now);
      if (now < start) start = now;
    },
    state(now) {
      advance(now);
      return { alien: index, age: now - start, ...phaseState(now - start) };
    },
  };
}
