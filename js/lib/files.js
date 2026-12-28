// File names and print size advice.

/** Lower-case ASCII slug, at most `max` characters. */
export function slugify(value, max = 40) {
  const slug = String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:(\/\/)?/, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, max).replace(/-+$/, '');
}

/** "qr-wifi-home-network.png" style names. */
export function downloadName(preset, label, ext) {
  const parts = ['qr', slugify(preset, 12), slugify(label, 32)].filter(Boolean);
  return `${parts.join('-')}.${ext}`;
}

/**
 * Smallest sensible printed width in centimetres: modules of at least
 * 0.5 mm, never under 2 cm, and about a tenth of the scanning distance.
 */
export function printAdvice(totalModules, distanceCm = 30) {
  const byModules = (totalModules * 0.5) / 10;
  const byDistance = distanceCm / 10;
  const side = Math.max(2, byModules, byDistance);
  return { sideCm: Math.ceil(side * 10) / 10, moduleMm: Math.round(((side * 10) / totalModules) * 100) / 100 };
}

/** "1.2 KB" style sizes. */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  // Just under 1 MB rounds to 1024.0 KB: show it as 1.00 MB instead.
  if (n < 1024 * 1024 && (n / 1024).toFixed(1) !== '1024.0') return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
