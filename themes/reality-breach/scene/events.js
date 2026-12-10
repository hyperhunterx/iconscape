// Pure logic: which icons moved, and what stage each rip is at. No DOM.

export const TEAR_LIFE = 8;
export const SLAM_LIFE = 1.4;
const SAME_PX = 8;
const MAX_CHANGES = 6; // more than this at once is a reshuffle (new resolution, icons hidden), not a drag
const TENTACLES = 5;
const REACH_PX = 170;

const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
// Renaming changes the label height, so compare the centre line and the top edge only.
const samePlace = (a, b) => Math.abs(a.x + a.w / 2 - (b.x + b.w / 2)) <= SAME_PX && Math.abs(a.y - b.y) <= SAME_PX;

export function diffIcons(prev, next) {
  const left = [...next];
  const removed = [];
  for (const p of prev) {
    const i = left.findIndex((n) => samePlace(p, n));
    if (i < 0) removed.push(p);
    else left.splice(i, 1);
  }
  return { removed, added: left };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ramp = (t, a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };

/** Rip opens, tentacles come out and go back, threads sew it shut, the scar fades. */
export function tearState(age) {
  const pop = clamp01(age / 0.35);
  const overshoot = 1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2;
  return {
    open: Math.max(0, overshoot) * (1 - ramp(age, 3.4, 5)),
    flash: age < 0.1 ? age / 0.1 : Math.max(0, 1 - (age - 0.1) / 1.2),
    reach: ramp(age, 0.35, 1.5) * (1 - ramp(age, 2.4, 3.4)),
    stitch: ramp(age, 3, 4.8),
    scar: age < 3 ? 0 : 1 - ramp(age, 5.5, TEAR_LIFE),
  };
}

/** Angles that point into the emptiest space around a rip. */
export function pickDirections(from, icons, view, count = TENTACLES) {
  const centres = icons.map(centre);
  const scored = [];
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    let score = 0;
    for (const k of [0.5, 1]) {
      const x = from.x + Math.cos(angle) * REACH_PX * k;
      const y = from.y + Math.sin(angle) * REACH_PX * k;
      if (x < 0 || y < 0 || x > view.w || y > view.h) { score += 3; continue; }
      score += centres.filter((c) => Math.hypot(c.x - x, c.y - y) < 70).length;
    }
    scored.push({ angle, score, i });
  }
  // Emptiest first, with a small penalty for crowding a tentacle already chosen so they fan out.
  const out = [];
  const gap = (a, b) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));
  while (out.length < count) {
    const cost = (s) => s.score + out.reduce((sum, o) => sum + Math.max(0, 5 - gap(o.i, s.i)) * 0.4, 0);
    const best = scored.filter((s) => !out.includes(s)).reduce((a, b) => (cost(b) < cost(a) ? b : a));
    out.push(best);
  }
  return out.map((s) => s.angle);
}

export function createEvents(random = Math.random) {
  let prev = null;
  let tears = [], slams = [];
  return {
    setIcons(icons, now, view) {
      const old = prev;
      prev = icons;
      if (!old) return false;
      const { removed, added } = diffIcons(old, icons);
      if (!removed.length && !added.length) return false;
      if (removed.length > MAX_CHANGES || added.length > MAX_CHANGES) return true;
      for (const r of removed) {
        const at = centre(r);
        tears.push({ ...at, born: now, seed: random(), angles: pickDirections(at, icons, view) });
      }
      for (const r of added) slams.push({ ...centre(r), born: now, seed: random() });
      tears = tears.slice(-4);
      return true;
    },
    tears(now) {
      tears = tears.filter((t) => now - t.born < TEAR_LIFE);
      return tears.map((t) => ({ ...t, age: now - t.born, ...tearState(now - t.born) }));
    },
    slams(now) {
      slams = slams.filter((s) => now - s.born < SLAM_LIFE);
      return slams.map((s) => ({ ...s, age: now - s.born }));
    },
  };
}
