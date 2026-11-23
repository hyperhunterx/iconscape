import { readFileSync } from 'node:fs';
import { parseIconsMessage } from '../themes/shared/host-link.js';

export const USER_VIEW = { w: 1536, h: 864 };

export function userDesktop() {
  const r = JSON.parse(readFileSync(new URL('./fixtures/user-desktop.json', import.meta.url), 'utf8'));
  return parseIconsMessage({ t: 'icons', r }, 1.25);
}

export const icon = (x, y) => ({ x, y, w: 75, h: 54 });
