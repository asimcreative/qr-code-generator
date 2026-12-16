// QR code encoder: text or bytes in, a module grid out.

import { BitBuffer } from './bits.js';
import { computeEcc } from './reed-solomon.js';
import {
  EC_LEVELS, MIN_VERSION, MAX_VERSION, assertLevel, blockLayout, dataCodewords,
} from './tables.js';
import {
  MODES, bestSingleMode, makeSegment, makeBytes, makeOptimalSegments, segmentsBitLength, versionGroup,
} from './segments.js';
import { createMatrix, drawFunctionPatterns, drawFormatBits, placeCodewords, applyMask } from './matrix.js';
import { penaltyScore } from './penalty.js';

export class CapacityError extends RangeError {
  constructor(message, details) {
    super(message);
    this.name = 'CapacityError';
    Object.assign(this, details);
  }
}

const PAD_BYTES = [0xec, 0x11];

/** Header, data, terminator and pad bytes for the chosen version and level. */
export function buildDataCodewords(segments, version, level) {
  const capacity = dataCodewords(version, level) * 8;
  const bb = new BitBuffer();
  for (const seg of segments) {
    bb.append(seg.mode.indicator, 4);
    bb.append(seg.numChars, seg.mode.countBits[versionGroup(version)]);
    bb.appendBuffer(seg.bits);
  }
  if (bb.length > capacity) throw new CapacityError('Data does not fit', { neededBits: bb.length, capacityBits: capacity });
  bb.append(0, Math.min(4, capacity - bb.length));
  bb.append(0, (8 - (bb.length % 8)) % 8);
  const bytes = Array.from(bb.toBytes());
  for (let i = 0; bytes.length < capacity / 8; i++) bytes.push(PAD_BYTES[i % 2]);
  return Uint8Array.from(bytes);
}

/** Split data into blocks, add error correction to each, and interleave. */
export function addErrorCorrection(data, version, level) {
  const blocks = [];
  let offset = 0;
  for (const group of blockLayout(version, level)) {
    for (let i = 0; i < group.count; i++) {
      const part = data.subarray(offset, offset + group.dataLength);
      offset += group.dataLength;
      blocks.push({ data: part, ecc: computeEcc(part, group.eccLength) });
    }
  }
  if (offset !== data.length) throw new Error('Data length does not match the block layout');
  const out = [];
  const maxData = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxData; i++) {
    for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  }
  const eccLength = blocks[0].ecc.length;
  for (let i = 0; i < eccLength; i++) {
    for (const b of blocks) out.push(b.ecc[i]);
  }
  return Uint8Array.from(out);
}

function normaliseOptions(options) {
  const opts = {
    ecLevel: 'M',
    minVersion: MIN_VERSION,
    maxVersion: MAX_VERSION,
    mask: -1,
    boostEcl: false,
    ...options,
  };
  assertLevel(opts.ecLevel);
  if (opts.version !== undefined && opts.version !== null) {
    opts.minVersion = opts.version;
    opts.maxVersion = opts.version;
  }
  const { minVersion: lo, maxVersion: hi } = opts;
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < MIN_VERSION || hi > MAX_VERSION || lo > hi) {
    throw new RangeError(`Version range must lie within ${MIN_VERSION} to ${MAX_VERSION}`);
  }
  if (!Number.isInteger(opts.mask) || opts.mask < -1 || opts.mask > 7) {
    throw new RangeError('Mask must be -1 (automatic) or 0 to 7');
  }
  return opts;
}

/**
 * Encode prepared segments. `segmentsFor(version)` lets the segment choice
 * depend on the version group (character count widths change at 10 and 27).
 */
export function encodeSegments(segmentsOrFn, options = {}) {
  const opts = normaliseOptions(options);
  const segmentsFor = typeof segmentsOrFn === 'function' ? segmentsOrFn : () => segmentsOrFn;

  let version = -1;
  let segments;
  let usedBits = Infinity;
  for (let v = opts.minVersion; v <= opts.maxVersion; v++) {
    segments = segmentsFor(v);
    usedBits = segmentsBitLength(segments, v);
    if (usedBits <= dataCodewords(v, opts.ecLevel) * 8) {
      version = v;
      break;
    }
  }
  if (version === -1) {
    const capacityBits = dataCodewords(opts.maxVersion, opts.ecLevel) * 8;
    throw new CapacityError(
      `Too much data for version ${opts.maxVersion} at level ${opts.ecLevel}: ` +
        (Number.isFinite(usedBits) ? `${usedBits} bits needed, ${capacityBits} available` : 'too many characters'),
      { neededBits: usedBits, capacityBits, maxVersion: opts.maxVersion, ecLevel: opts.ecLevel },
    );
  }

  let ecLevel = opts.ecLevel;
  if (opts.boostEcl) {
    for (const level of EC_LEVELS.slice(EC_LEVELS.indexOf(ecLevel) + 1)) {
      if (usedBits <= dataCodewords(version, level) * 8) ecLevel = level;
    }
  }

  const data = buildDataCodewords(segments, version, ecLevel);
  const codewords = addErrorCorrection(data, version, ecLevel);

  const m = createMatrix(version);
  drawFunctionPatterns(m);
  placeCodewords(m, codewords);

  let mask = opts.mask;
  const penalties = [];
  if (mask === -1) {
    let best = Infinity;
    for (let p = 0; p < 8; p++) {
      applyMask(m, p);
      drawFormatBits(m, ecLevel, p);
      const score = penaltyScore(m.modules, m.size);
      penalties.push(score.total);
      if (score.total < best) {
        best = score.total;
        mask = p;
      }
      applyMask(m, p);
    }
  }
  applyMask(m, mask);
  drawFormatBits(m, ecLevel, mask);

  return {
    version,
    size: m.size,
    ecLevel,
    requestedEcLevel: opts.ecLevel,
    mask,
    penalties,
    modules: m.modules,
    reserved: m.reserved,
    segments: segments.map((s) => ({ mode: s.mode.name, numChars: s.numChars, text: s.text })),
    dataBits: usedBits,
    capacityBits: dataCodewords(version, ecLevel) * 8,
    /** 1 if the module at column x, row y is dark. */
    get(x, y) {
      return this.modules[y * this.size + x];
    },
  };
}

/**
 * Encode text. `mode` is 'optimal' (mix modes for the fewest bits, the
 * default), 'auto' (one mode for the whole text), or a mode name.
 */
export function encodeText(text, options = {}) {
  if (typeof text !== 'string') throw new TypeError('Text must be a string');
  const { mode = 'optimal', ...rest } = options;
  if (mode === 'optimal') {
    const cache = new Map();
    return encodeSegments((v) => {
      const g = versionGroup(v);
      if (!cache.has(g)) cache.set(g, makeOptimalSegments(text, v));
      return cache.get(g);
    }, rest);
  }
  let chosen;
  if (mode === 'auto') chosen = bestSingleMode(text);
  else chosen = MODES[mode];
  if (!chosen) throw new RangeError(`Unknown mode "${mode}"`);
  const segments = text.length === 0 ? [] : [makeSegment(text, chosen)];
  return encodeSegments(segments, rest);
}

/** Encode raw bytes in byte mode. */
export function encodeBytes(bytes, options = {}) {
  return encodeSegments([makeBytes(bytes)], options);
}

/** Rows of 0/1 numbers, handy for tests and custom renderers. */
export function toRows(qr) {
  const rows = [];
  for (let y = 0; y < qr.size; y++) rows.push(Array.from(qr.modules.subarray(y * qr.size, (y + 1) * qr.size)));
  return rows;
}
