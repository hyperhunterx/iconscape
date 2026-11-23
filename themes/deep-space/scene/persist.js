const KEY = 'iconscape.deep-space.bodies';
const KINDS = new Set(['planet', 'moon', 'horizon', 'distant']);

const valid = (b) => b && typeof b.id === 'string' && KINDS.has(b.kind)
  && [b.x, b.y, b.r, b.seed].every(Number.isFinite);

export function loadBodies(storage) {
  try {
    const data = JSON.parse(storage.getItem(KEY));
    if (!data || data.version !== 1 || !Array.isArray(data.bodies)) return [];
    return data.bodies.filter(valid).map((b) => ({ ...b, icons: [] }));
  } catch {
    return [];
  }
}

export function saveBodies(storage, bodies) {
  try {
    const slim = bodies.map(({ id, kind, x, y, r, seed }) => ({ id, kind, x, y, r, seed }));
    storage.setItem(KEY, JSON.stringify({ version: 1, bodies: slim }));
  } catch { /* storage full or blocked: the scene still works, it just forgets seeds */ }
}
