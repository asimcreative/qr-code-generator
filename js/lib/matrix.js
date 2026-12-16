// The module grid: function patterns, format and version information,
// codeword placement and the eight data masks.
// Coordinates are (x, y) = (column, row); index = y * size + x.

import { alignmentPositions, symbolSize, EC_FORMAT_BITS, assertLevel } from './tables.js';

export function createMatrix(version) {
  const size = symbolSize(version);
  return {
    version,
    size,
    modules: new Uint8Array(size * size),
    // 1 where a module belongs to a function pattern and must not hold data.
    reserved: new Uint8Array(size * size),
  };
}

function setFunction(m, x, y, dark) {
  const i = y * m.size + x;
  m.modules[i] = dark ? 1 : 0;
  m.reserved[i] = 1;
}

/** 15-bit format information: level and mask, BCH(15,5) protected and XOR-ed with 0x5412. */
export function formatBits(level, mask) {
  assertLevel(level);
  if (!Number.isInteger(mask) || mask < 0 || mask > 7) throw new RangeError('Mask must be 0 to 7');
  const data = (EC_FORMAT_BITS[level] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** 18-bit version information (versions 7 and up), BCH(18,6) protected. */
export function versionBits(version) {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const bit = (value, i) => ((value >>> i) & 1) !== 0;

function drawFinder(m, cx, cy) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= m.size || y >= m.size) continue;
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      // Dark ring, light ring, 3x3 dark centre, light separator.
      setFunction(m, x, y, dist !== 2 && dist !== 4);
    }
  }
}

function drawAlignment(m, cx, cy) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      setFunction(m, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
}

/** Write both copies of the format information and the fixed dark module. */
export function drawFormatBits(m, level, mask) {
  const bits = formatBits(level, mask);
  const s = m.size;
  // Around the top-left finder.
  for (let i = 0; i <= 5; i++) setFunction(m, 8, i, bit(bits, i));
  setFunction(m, 8, 7, bit(bits, 6));
  setFunction(m, 8, 8, bit(bits, 7));
  setFunction(m, 7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) setFunction(m, 14 - i, 8, bit(bits, i));
  // Split between the top-right and bottom-left finders.
  for (let i = 0; i < 8; i++) setFunction(m, s - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) setFunction(m, 8, s - 15 + i, bit(bits, i));
  setFunction(m, 8, s - 8, true);
}

function drawVersion(m) {
  if (m.version < 7) return;
  const bits = versionBits(m.version);
  for (let i = 0; i < 18; i++) {
    const a = m.size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFunction(m, a, b, bit(bits, i));
    setFunction(m, b, a, bit(bits, i));
  }
}

/** Finders, separators, timing, alignment, version info and reserved format areas. */
export function drawFunctionPatterns(m) {
  const s = m.size;
  for (let i = 0; i < s; i++) {
    setFunction(m, 6, i, i % 2 === 0);
    setFunction(m, i, 6, i % 2 === 0);
  }
  drawFinder(m, 3, 3);
  drawFinder(m, s - 4, 3);
  drawFinder(m, 3, s - 4);

  const pos = alignmentPositions(m.version);
  const last = pos.length - 1;
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      // Skip the three corners taken by finder patterns.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      drawAlignment(m, pos[i], pos[j]);
    }
  }
  // Placeholder so the format areas are reserved before data is placed.
  drawFormatBits(m, 'M', 0);
  drawVersion(m);
}

/**
 * Place codewords in the zigzag order: two-module columns from the right,
 * alternating up and down, skipping the vertical timing column and every
 * reserved module. Leftover remainder modules stay light.
 */
export function placeCodewords(m, codewords) {
  const s = m.size;
  const totalBits = codewords.length * 8;
  let i = 0;
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < s; vert++) {
      const y = upward ? s - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const idx = y * s + x;
        if (m.reserved[idx] || i >= totalBits) continue;
        m.modules[idx] = (codewords[i >>> 3] >>> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }
  if (i !== totalBits) throw new Error(`Placed ${i} of ${totalBits} bits`);
}

/** The eight mask conditions; a data module is inverted where it is true. */
export const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** XOR a mask over the data modules. Applying it twice undoes it. */
export function applyMask(m, mask) {
  const cond = MASKS[mask];
  if (!cond) throw new RangeError('Mask must be 0 to 7');
  const s = m.size;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = y * s + x;
      if (!m.reserved[idx] && cond(x, y)) m.modules[idx] ^= 1;
    }
  }
}
