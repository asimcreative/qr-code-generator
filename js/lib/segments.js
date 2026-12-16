// Turning text into QR data segments: numeric, alphanumeric and byte modes,
// plus a search for the shortest mix of modes.

import { BitBuffer } from './bits.js';

export const ALPHANUMERIC_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export const MODES = {
  numeric: { name: 'numeric', indicator: 0x1, countBits: [10, 12, 14] },
  alphanumeric: { name: 'alphanumeric', indicator: 0x2, countBits: [9, 11, 13] },
  byte: { name: 'byte', indicator: 0x4, countBits: [8, 16, 16] },
};

const MODE_ORDER = [MODES.byte, MODES.alphanumeric, MODES.numeric];

const encoder = new TextEncoder();

/** UTF-8 bytes of a string. Lone surrogates become U+FFFD. */
export function utf8(text) {
  return encoder.encode(text);
}

/** 0 for versions 1-9, 1 for 10-26, 2 for 27-40. */
export function versionGroup(version) {
  return version <= 9 ? 0 : version <= 26 ? 1 : 2;
}

/** Bits used by the character count field for a mode at a version. */
export function charCountBits(mode, version) {
  return mode.countBits[versionGroup(version)];
}

export function isNumeric(text) {
  return /^[0-9]*$/.test(text);
}

export function isAlphanumeric(text) {
  for (const ch of text) if (!ALPHANUMERIC_CHARSET.includes(ch)) return false;
  return true;
}

/** Digits only: groups of three become 10 bits, then 7 or 4 bits for the rest. */
export function makeNumeric(digits) {
  if (!isNumeric(digits)) throw new TypeError('Numeric mode accepts the digits 0-9 only');
  const bits = new BitBuffer();
  for (let i = 0; i < digits.length; i += 3) {
    const chunk = digits.slice(i, i + 3);
    bits.append(Number(chunk), chunk.length * 3 + 1);
  }
  return { mode: MODES.numeric, numChars: digits.length, bits, text: digits };
}

/** 0-9, A-Z (upper case), space and $ % * + - . / : as pairs of 11 bits. */
export function makeAlphanumeric(text) {
  if (!isAlphanumeric(text)) {
    throw new TypeError('Alphanumeric mode accepts 0-9, A-Z, space and $ % * + - . / : only');
  }
  const bits = new BitBuffer();
  let i = 0;
  for (; i + 1 < text.length; i += 2) {
    const value = ALPHANUMERIC_CHARSET.indexOf(text[i]) * 45 + ALPHANUMERIC_CHARSET.indexOf(text[i + 1]);
    bits.append(value, 11);
  }
  if (i < text.length) bits.append(ALPHANUMERIC_CHARSET.indexOf(text[i]), 6);
  return { mode: MODES.alphanumeric, numChars: text.length, bits, text };
}

/** Any text (as UTF-8) or raw bytes, 8 bits each. */
export function makeBytes(data) {
  const text = typeof data === 'string' ? data : null;
  const bytes = text !== null ? utf8(text) : Uint8Array.from(data);
  const bits = new BitBuffer();
  for (const b of bytes) bits.append(b, 8);
  return { mode: MODES.byte, numChars: bytes.length, bits, text };
}

/** The most compact mode that can hold the whole text on its own. */
export function bestSingleMode(text) {
  if (text.length > 0 && isNumeric(text)) return MODES.numeric;
  if (text.length > 0 && isAlphanumeric(text)) return MODES.alphanumeric;
  return MODES.byte;
}

export function makeSegment(text, mode) {
  if (mode === MODES.numeric) return makeNumeric(text);
  if (mode === MODES.alphanumeric) return makeAlphanumeric(text);
  return makeBytes(text);
}

/**
 * Bits needed for the segments at a version (headers included), or
 * Infinity when a segment has more characters than its count field allows.
 */
export function segmentsBitLength(segments, version) {
  let total = 0;
  for (const seg of segments) {
    const ccBits = charCountBits(seg.mode, version);
    if (seg.numChars >= 2 ** ccBits) return Infinity;
    total += 4 + ccBits + seg.bits.length;
  }
  return total;
}

/**
 * Split text into segments with the fewest total bits for a version group,
 * switching between numeric, alphanumeric and byte modes where it pays off.
 * Costs are counted in sixths of a bit so numeric (10/3 bits per digit) and
 * alphanumeric (11/2 bits per character) stay whole numbers.
 */
export function makeOptimalSegments(text, version) {
  const codePoints = Array.from(text);
  if (codePoints.length === 0) return [];

  const headCosts = MODE_ORDER.map((m) => (4 + charCountBits(m, version)) * 6);
  let prevCosts = headCosts.slice();
  const charModes = [];

  for (const ch of codePoints) {
    const modes = [null, null, null];
    const costs = [Infinity, Infinity, Infinity];
    costs[0] = prevCosts[0] + utf8(ch).length * 8 * 6;
    modes[0] = MODE_ORDER[0];
    if (ALPHANUMERIC_CHARSET.includes(ch)) {
      costs[1] = prevCosts[1] + 33;
      modes[1] = MODE_ORDER[1];
    }
    if (ch >= '0' && ch <= '9') {
      costs[2] = prevCosts[2] + 20;
      modes[2] = MODE_ORDER[2];
    }
    // Ending a segment here (rounded up to a whole bit) and starting another.
    for (let to = 0; to < 3; to++) {
      for (let from = 0; from < 3; from++) {
        if (modes[from] === null) continue;
        const cost = Math.ceil(costs[from] / 6) * 6 + headCosts[to];
        if (cost < costs[to]) {
          costs[to] = cost;
          modes[to] = MODE_ORDER[from];
        }
      }
    }
    charModes.push(modes);
    prevCosts = costs;
  }

  let best = 0;
  for (let i = 1; i < 3; i++) if (prevCosts[i] < prevCosts[best]) best = i;
  let mode = MODE_ORDER[best];
  const perChar = new Array(codePoints.length);
  for (let i = codePoints.length - 1; i >= 0; i--) {
    mode = charModes[i][MODE_ORDER.indexOf(mode)];
    perChar[i] = mode;
  }

  const segments = [];
  let start = 0;
  for (let i = 1; i <= codePoints.length; i++) {
    if (i === codePoints.length || perChar[i] !== perChar[start]) {
      segments.push(makeSegment(codePoints.slice(start, i).join(''), perChar[start]));
      start = i;
    }
  }
  return segments;
}

/**
 * Most characters of one mode that fit in a given number of data bits
 * at a version (one segment, header included).
 */
export function maxCharacters(mode, version, dataBits) {
  const ccBits = charCountBits(mode, version);
  const bits = dataBits - 4 - ccBits;
  if (bits < 0) return 0;
  let chars;
  if (mode === MODES.numeric) {
    const rem = bits % 10;
    chars = Math.floor(bits / 10) * 3 + (rem >= 7 ? 2 : rem >= 4 ? 1 : 0);
  } else if (mode === MODES.alphanumeric) {
    chars = Math.floor(bits / 11) * 2 + (bits % 11 >= 6 ? 1 : 0);
  } else {
    chars = Math.floor(bits / 8);
  }
  return Math.min(chars, 2 ** ccBits - 1);
}
