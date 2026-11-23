export const INITIAL_QUALITY = Object.freeze({ quality: 1, slowSince: null, goodSince: null });

const SLOW_MS = 45, IGNORE_MS = 500, DROP_AFTER = 2000, RECOVER_AFTER = 30000;

/** Render-scale controller: 75% after 2 s below ~22 fps, back to 100% after 30 s of smooth frames. */
export function stepQuality(s, now, gap) {
  if (gap >= IGNORE_MS) return { ...s, slowSince: null, goodSince: null };
  if (gap > SLOW_MS) {
    const slowSince = s.slowSince ?? now;
    if (s.quality === 1 && now - slowSince > DROP_AFTER) return { quality: 0.75, slowSince: null, goodSince: null };
    return { ...s, slowSince, goodSince: null };
  }
  const goodSince = s.goodSince ?? now;
  if (s.quality < 1 && now - goodSince > RECOVER_AFTER) return { quality: 1, slowSince: null, goodSince: null };
  return { ...s, slowSince: null, goodSince };
}
