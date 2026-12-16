// Saved look-and-feel options. Field contents (WiFi passwords, contact
// details) are never saved; only these style choices are.

import { parseHex } from './color.js';
import { PRESETS } from './presets.js';

export const STORAGE_KEY = 'qrg-settings';

export const DEFAULTS = Object.freeze({
  preset: 'url',
  ecLevel: 'M',
  foreground: '#000000',
  background: '#ffffff',
  transparent: false,
  margin: 4,
  pngSize: 1024,
  logoScale: 0.2,
  logoPadding: 1,
  autoRaise: true,
  minVersion: 0,
  mask: -1,
  mode: 'optimal',
  boostEcl: true,
});

export const PNG_SIZES = [256, 512, 1024, 2048, 4096];
export const MODES = ['optimal', 'auto', 'byte'];

export function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Fill gaps and fix out-of-range values so the page always starts sane. */
export function normalizeSettings(input) {
  const s = { ...DEFAULTS };
  if (!input || typeof input !== 'object') return s;
  if (typeof input.preset === 'string' && PRESETS[input.preset]) s.preset = input.preset;
  if (['L', 'M', 'Q', 'H'].includes(input.ecLevel)) s.ecLevel = input.ecLevel;
  if (parseHex(input.foreground)) s.foreground = String(input.foreground).trim().toLowerCase();
  if (parseHex(input.background)) s.background = String(input.background).trim().toLowerCase();
  s.transparent = input.transparent === true;
  s.margin = clampInt(input.margin, 0, 10, DEFAULTS.margin);
  s.pngSize = PNG_SIZES.includes(Number(input.pngSize)) ? Number(input.pngSize) : DEFAULTS.pngSize;
  const scale = Number(input.logoScale);
  s.logoScale = Number.isFinite(scale) ? Math.min(0.3, Math.max(0.05, Math.round(scale * 100) / 100)) : DEFAULTS.logoScale;
  s.logoPadding = clampInt(input.logoPadding, 0, 3, DEFAULTS.logoPadding);
  s.autoRaise = input.autoRaise !== false;
  s.minVersion = clampInt(input.minVersion, 0, 40, 0);
  s.mask = clampInt(input.mask, -1, 7, -1);
  s.mode = MODES.includes(input.mode) ? input.mode : DEFAULTS.mode;
  s.boostEcl = input.boostEcl !== false;
  return s;
}

export function parseSettings(json) {
  try {
    return normalizeSettings(JSON.parse(json));
  } catch {
    return { ...DEFAULTS };
  }
}
