// Colour checks so a styled code still scans: enough contrast, and dark
// modules on a light background.

/** Parse #rgb or #rrggbb into { r, g, b } (0-255), or null. */
export function parseHex(value) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value ?? '').trim());
  if (!m) return null;
  let hex = m[1];
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const n = parseInt(hex, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function toHex({ r, g, b }) {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(rgb) {
  const ch = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(rgb.r) + 0.7152 * ch(rgb.g) + 0.0722 * ch(rgb.b);
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Check foreground and background colours. `background` may be
 * 'transparent'. Returns { ok, ratio, problems } where problems are
 * short sentences for the page.
 */
export function checkColors(foreground, background) {
  const fg = parseHex(foreground);
  const problems = [];
  if (!fg) return { ok: false, ratio: null, problems: ['The code colour is not a valid hex colour.'] };
  if (background === 'transparent') {
    const lum = luminance(fg);
    if (lum > 0.4) problems.push('With a transparent background the code needs a dark colour, or it will vanish on light pages.');
    return { ok: problems.length === 0, ratio: null, problems };
  }
  const bg = parseHex(background);
  if (!bg) return { ok: false, ratio: null, problems: ['The background colour is not a valid hex colour.'] };
  const ratio = contrastRatio(fg, bg);
  if (luminance(fg) > luminance(bg)) {
    problems.push('Light code on a dark background is inverted. Many scanner apps cannot read it.');
  }
  if (ratio < 3) {
    problems.push(`Contrast is only ${ratio.toFixed(1)}:1. Aim for at least 4:1 so phones read it in poor light.`);
  } else if (ratio < 4) {
    problems.push(`Contrast is ${ratio.toFixed(1)}:1. It may scan, but 4:1 or more is safer.`);
  }
  return { ok: problems.length === 0, ratio, problems };
}
