// Rendering helpers: SVG markup, dark-module runs for canvas drawing, and
// the logo area with a check of how much error correction it uses up.

import { alignmentPositions, blockLayout, totalCodewords } from './tables.js';

/**
 * Index of the interleaved codeword each module holds, or -1 for function
 * patterns and remainder bits. Follows the same zigzag as placement.
 */
export function moduleCodewordMap(qr) {
  const s = qr.size;
  const map = new Int32Array(s * s).fill(-1);
  const totalBits = totalCodewords(qr.version) * 8;
  let i = 0;
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < s; vert++) {
      const y = upward ? s - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const idx = y * s + right - j;
        if (qr.reserved[idx] || i >= totalBits) continue;
        map[idx] = i >>> 3;
        i++;
      }
    }
  }
  return map;
}

/** Block number for each interleaved codeword position. */
export function codewordBlocks(version, level) {
  const blocks = [];
  for (const g of blockLayout(version, level)) {
    for (let i = 0; i < g.count; i++) blocks.push(g);
  }
  const owner = [];
  const maxData = Math.max(...blocks.map((b) => b.dataLength));
  for (let i = 0; i < maxData; i++) blocks.forEach((b, n) => { if (i < b.dataLength) owner.push(n); });
  for (let i = 0; i < blocks[0].eccLength; i++) blocks.forEach((_, n) => owner.push(n));
  return { owner, blocks };
}

/**
 * A centred square for a logo, in modules. `scale` is the share of the
 * symbol width (0 to 0.4). The side keeps the parity of the symbol so the
 * square sits exactly in the middle.
 */
export function logoArea(size, scale) {
  if (!(scale > 0)) return null;
  let side = Math.round(size * Math.min(scale, 0.4));
  if (side % 2 !== size % 2) side += 1;
  side = Math.min(side, size);
  const start = (size - side) / 2;
  return { x: start, y: start, w: side, h: side };
}

const inArea = (area, x, y) => area && x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h;

/** True if (x, y) is part of an alignment pattern (not a finder corner). */
export function isAlignmentModule(version, x, y) {
  const pos = alignmentPositions(version);
  const last = pos.length - 1;
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      if (Math.abs(x - pos[i]) <= 2 && Math.abs(y - pos[j]) <= 2) return true;
    }
  }
  return false;
}

/**
 * How badly a logo area damages the code. Every codeword with a module
 * under the logo counts as damaged. Reed-Solomon can repair floor(ecc/2)
 * per block, and `margin` keeps part of that free for print and camera
 * errors. Finder, timing, format and version modules must stay visible.
 * Alignment patterns may be covered (phones cope), but it is reported.
 */
export function logoDamage(qr, area, margin = 0.75) {
  const map = moduleCodewordMap(qr);
  const { owner, blocks } = codewordBlocks(qr.version, qr.ecLevel);
  const damagedCodewords = new Set();
  let functionModules = 0;
  let alignmentModules = 0;
  for (let y = area.y; y < area.y + area.h; y++) {
    for (let x = area.x; x < area.x + area.w; x++) {
      const idx = y * qr.size + x;
      if (map[idx] >= 0) damagedCodewords.add(map[idx]);
      else if (qr.reserved[idx]) {
        if (isAlignmentModule(qr.version, x, y)) alignmentModules++;
        else functionModules++;
      }
    }
  }
  const perBlock = blocks.map((b) => ({ damaged: 0, correctable: Math.floor(b.eccLength / 2) }));
  for (const cw of damagedCodewords) perBlock[owner[cw]].damaged++;
  const worst = Math.max(...perBlock.map((b) => b.damaged / b.correctable));
  return {
    damagedCodewords: damagedCodewords.size,
    functionModules,
    alignmentModules,
    perBlock,
    usage: worst,
    ok: worst <= margin && functionModules === 0,
  };
}

/** Largest logo scale (step 0.01) that passes logoDamage, or 0. */
export function maxLogoScale(qr, margin = 0.75) {
  let best = 0;
  for (let pct = 1; pct <= 40; pct++) {
    const area = logoArea(qr.size, pct / 100);
    if (!area || area.w < 1) continue;
    if (logoDamage(qr, area, margin).ok) best = pct / 100;
    else if (best > 0) break;
  }
  return best;
}

/**
 * Call fn(x, y, length) for each horizontal run of dark modules, skipping
 * modules inside `skip` (the logo area). Coordinates are in modules.
 */
export function forEachDarkRun(qr, fn, skip = null) {
  const s = qr.size;
  for (let y = 0; y < s; y++) {
    let x = 0;
    while (x < s) {
      if (!qr.modules[y * s + x] || inArea(skip, x, y)) { x++; continue; }
      const start = x;
      while (x < s && qr.modules[y * s + x] && !inArea(skip, x, y)) x++;
      fn(start, y, x - start);
    }
  }
}

/** SVG path data for the dark modules, shifted by the quiet zone. */
export function pathData(qr, margin = 4, skip = null) {
  const parts = [];
  forEachDarkRun(qr, (x, y, len) => parts.push(`M${x + margin} ${y + margin}h${len}v1h-${len}z`), skip);
  return parts.join('');
}

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * A complete SVG document. Options: foreground, background (hex or
 * 'transparent'), margin (quiet zone in modules), size (pixels for the
 * width and height attributes), title, logo { href, area, padding }.
 */
export function toSvg(qr, options = {}) {
  const {
    foreground = '#000000',
    background = '#ffffff',
    margin = 4,
    size = null,
    title = 'QR code',
    logo = null,
  } = options;
  const total = qr.size + margin * 2;
  const clear = logo && logo.area ? logo.area : null;
  const out = [];
  const dims = size ? ` width="${size}" height="${size}"` : '';
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}"${dims} shape-rendering="crispEdges" role="img">`);
  if (title) out.push(`<title>${escapeXml(title)}</title>`);
  if (background !== 'transparent') out.push(`<rect width="${total}" height="${total}" fill="${escapeXml(background)}"/>`);
  out.push(`<path fill="${escapeXml(foreground)}" d="${pathData(qr, margin, clear)}"/>`);
  if (clear && logo.href) {
    const pad = Math.max(0, Math.min(logo.padding ?? 0.5, clear.w / 3));
    const x = clear.x + margin + pad;
    const w = clear.w - pad * 2;
    out.push(`<image href="${escapeXml(logo.href)}" x="${x}" y="${x}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid meet"/>`);
  }
  out.push('</svg>');
  return out.join('');
}

/** Pixels per module for a target image width, at least 1. */
export function moduleScale(qr, margin, targetPixels) {
  return Math.max(1, Math.floor(targetPixels / (qr.size + margin * 2)));
}
