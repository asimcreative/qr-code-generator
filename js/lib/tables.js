// Version and error correction tables from ISO/IEC 18004, plus the helpers
// that turn them into capacities.

export const MIN_VERSION = 1;
export const MAX_VERSION = 40;

/** Error correction levels, in increasing strength. */
export const EC_LEVELS = ['L', 'M', 'Q', 'H'];

/** Two-bit value stored in the format information for each level. */
export const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

/** Approximate share of codewords each level can restore. */
export const EC_RECOVERY = { L: 0.07, M: 0.15, Q: 0.25, H: 0.3 };

// Index = version (index 0 unused).
const ECC_PER_BLOCK = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};

const BLOCK_COUNT = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

export function assertVersion(version) {
  if (!Number.isInteger(version) || version < MIN_VERSION || version > MAX_VERSION) {
    throw new RangeError(`Version must be an integer from ${MIN_VERSION} to ${MAX_VERSION}`);
  }
}

export function assertLevel(level) {
  if (!EC_LEVELS.includes(level)) {
    throw new RangeError('Error correction level must be L, M, Q or H');
  }
}

/** Width and height of the symbol in modules (21 for version 1, 177 for 40). */
export function symbolSize(version) {
  assertVersion(version);
  return version * 4 + 17;
}

/**
 * Centre coordinates of the alignment patterns along one axis.
 * Version 1 has none; the list is the same for rows and columns.
 */
export function alignmentPositions(version) {
  assertVersion(version);
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = symbolSize(version);
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const result = [6];
  for (let pos = size - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

/** Modules left for data and error correction after all function patterns. */
export function rawDataModules(version) {
  assertVersion(version);
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

/** Total codewords (data + error correction) in the symbol. */
export function totalCodewords(version) {
  return Math.floor(rawDataModules(version) / 8);
}

/** Leftover modules that hold no codeword (0, 3, 4 or 7). */
export function remainderBits(version) {
  return rawDataModules(version) % 8;
}

export function eccCodewordsPerBlock(version, level) {
  assertVersion(version);
  assertLevel(level);
  return ECC_PER_BLOCK[level][version];
}

export function blockCount(version, level) {
  assertVersion(version);
  assertLevel(level);
  return BLOCK_COUNT[level][version];
}

/** Data codewords available at this version and level. */
export function dataCodewords(version, level) {
  return totalCodewords(version) - eccCodewordsPerBlock(version, level) * blockCount(version, level);
}

/**
 * Block layout: groups of blocks that share a data length.
 * Returns [{ count, dataLength, eccLength }], short blocks first.
 */
export function blockLayout(version, level) {
  const blocks = blockCount(version, level);
  const ecc = eccCodewordsPerBlock(version, level);
  const total = totalCodewords(version);
  const longBlocks = total % blocks;
  const shortLength = Math.floor(total / blocks);
  const layout = [{ count: blocks - longBlocks, dataLength: shortLength - ecc, eccLength: ecc }];
  if (longBlocks > 0) layout.push({ count: longBlocks, dataLength: shortLength - ecc + 1, eccLength: ecc });
  return layout;
}
