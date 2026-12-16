import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatrix, drawFunctionPatterns, formatBits, versionBits, applyMask, MASKS, placeCodewords,
} from '../js/lib/matrix.js';
import { rawDataModules, EC_LEVELS } from '../js/lib/tables.js';

// Format information strings from ISO/IEC 18004 Annex C (level, mask 0..7).
const FORMAT_TABLE = {
  L: ['111011111000100', '111001011110011', '111110110101010', '111100010011101', '110011000101111', '110001100011000', '110110001000001', '110100101110110'],
  M: ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'],
  Q: ['011010101011111', '011000001101000', '011111100110001', '011101000000110', '010010010110100', '010000110000011', '010111011011010', '010101111101101'],
  H: ['001011010001001', '001001110111110', '001110011100111', '001100111010000', '000011101100010', '000001001010101', '000110100001100', '000100000111011'],
};

test('format information matches the standard table', () => {
  for (const level of EC_LEVELS) {
    for (let mask = 0; mask < 8; mask++) {
      assert.equal(formatBits(level, mask).toString(2).padStart(15, '0'), FORMAT_TABLE[level][mask], `${level}${mask}`);
    }
  }
  assert.throws(() => formatBits('M', 8), RangeError);
  assert.throws(() => formatBits('X', 0), RangeError);
});

test('format codes are at least 7 bits apart from each other', () => {
  const codes = EC_LEVELS.flatMap((l) => [0, 1, 2, 3, 4, 5, 6, 7].map((m) => formatBits(l, m)));
  for (let i = 0; i < codes.length; i++) {
    for (let j = i + 1; j < codes.length; j++) {
      let d = codes[i] ^ codes[j];
      let n = 0;
      while (d) { n += d & 1; d >>>= 1; }
      assert.ok(n >= 7);
    }
  }
});

test('version information matches the standard table', () => {
  assert.equal(versionBits(7), 0x07c94);
  assert.equal(versionBits(8), 0x085bc);
  assert.equal(versionBits(21), 0x15683);
  assert.equal(versionBits(40), 0x28c69);
});

test('function patterns leave exactly the data modules free for every version', () => {
  for (let v = 1; v <= 40; v++) {
    const m = createMatrix(v);
    drawFunctionPatterns(m);
    const free = m.reserved.reduce((n, r) => n + (r ? 0 : 1), 0);
    assert.equal(free, rawDataModules(v), `version ${v}`);
    // The dark module next to the bottom-left finder.
    assert.equal(m.modules[(m.size - 8) * m.size + 8], 1);
  }
});

test('finder patterns, separators and timing patterns', () => {
  const m = createMatrix(2);
  drawFunctionPatterns(m);
  const row = (y) => Array.from(m.modules.subarray(y * m.size, (y + 1) * m.size)).join('');
  assert.equal(row(0).slice(0, 8), '11111110');
  assert.equal(row(2).slice(0, 8), '10111010');
  assert.equal(row(7).slice(0, 8), '00000000');
  assert.equal(row(6).slice(8, m.size - 8), '101010101');
  // Alignment pattern centred on (18, 18).
  assert.equal(row(16).slice(16, 21), '11111');
  assert.equal(row(17).slice(16, 21), '10001');
  assert.equal(row(18).slice(16, 21), '10101');
});

test('mask conditions at a few points', () => {
  const at = (mask, x, y) => (MASKS[mask](x, y) ? 1 : 0);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k, 0, 0)), [1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k, 1, 0)), [0, 1, 0, 0, 1, 1, 1, 0]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k, 2, 3)), [0, 0, 0, 0, 0, 1, 1, 0]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k, 5, 4)), [0, 1, 0, 1, 0, 0, 1, 0]);
});

test('applying a mask twice restores the matrix and never touches function patterns', () => {
  const m = createMatrix(3);
  drawFunctionPatterns(m);
  const before = m.modules.slice();
  for (let k = 0; k < 8; k++) {
    applyMask(m, k);
    for (let i = 0; i < m.modules.length; i++) if (m.reserved[i]) assert.equal(m.modules[i], before[i]);
    applyMask(m, k);
    assert.deepEqual(m.modules, before);
  }
  assert.throws(() => applyMask(m, 9), RangeError);
});

test('codeword placement fills every free module except the remainder bits', () => {
  const m = createMatrix(2); // 44 codewords and 7 remainder bits
  drawFunctionPatterns(m);
  placeCodewords(m, new Uint8Array(44).fill(0xff));
  let darkData = 0;
  for (let i = 0; i < m.modules.length; i++) if (!m.reserved[i]) darkData += m.modules[i];
  assert.equal(darkData, 44 * 8);
  assert.throws(() => placeCodewords(createMatrixWithPatterns(2), new Uint8Array(45)), Error);
});

function createMatrixWithPatterns(v) {
  const m = createMatrix(v);
  drawFunctionPatterns(m);
  return m;
}

test('the first codeword goes up the two rightmost columns from the bottom', () => {
  const m = createMatrixWithPatterns(1);
  const codewords = new Uint8Array(26);
  codewords[0] = 0b10100000;
  placeCodewords(m, codewords);
  const s = m.size;
  // Bit order: (20,20) (19,20) (20,19) (19,19) ...
  assert.equal(m.modules[20 * s + 20], 1);
  assert.equal(m.modules[20 * s + 19], 0);
  assert.equal(m.modules[19 * s + 20], 1);
  assert.equal(m.modules[19 * s + 19], 0);
});
