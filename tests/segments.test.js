import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BitBuffer } from '../js/lib/bits.js';
import {
  MODES, makeNumeric, makeAlphanumeric, makeBytes, bestSingleMode, isNumeric, isAlphanumeric,
  charCountBits, segmentsBitLength, makeOptimalSegments, makeSegment, maxCharacters, utf8,
} from '../js/lib/segments.js';

test('bit buffer appends high bit first and packs into bytes', () => {
  const b = new BitBuffer().append(0b101, 3).append(0x1f, 5).append(1, 1);
  assert.equal(b.toString(), '101111111');
  assert.deepEqual(Array.from(b.toBytes()), [0xbf, 0x80]);
  assert.equal(b.length, 9);
  assert.throws(() => b.append(8, 3), RangeError);
  assert.throws(() => b.append(-1, 3), RangeError);
  assert.throws(() => b.append(1, 32), RangeError);
  assert.equal(new BitBuffer().append(0, 0).length, 0);
});

test('numeric mode: ISO example "01234567"', () => {
  const seg = makeNumeric('01234567');
  assert.equal(seg.numChars, 8);
  assert.equal(seg.bits.toString(), '0000001100' + '0101011001' + '1000011');
});

test('numeric mode: one and two trailing digits', () => {
  assert.equal(makeNumeric('8').bits.toString(), '1000');
  assert.equal(makeNumeric('99').bits.toString(), '1100011');
  assert.equal(makeNumeric('').bits.length, 0);
  assert.throws(() => makeNumeric('12a'), TypeError);
});

test('alphanumeric mode: "AC-42"', () => {
  assert.equal(makeAlphanumeric('AC-42').bits.toString(), '00111001110' + '11100111001' + '000010');
});

test('alphanumeric mode: "HELLO WORLD"', () => {
  const seg = makeAlphanumeric('HELLO WORLD');
  assert.equal(seg.numChars, 11);
  assert.equal(
    seg.bits.toString(),
    '01100001011' + '01111000110' + '10001011100' + '10110111000' + '10011010100' + '001101',
  );
  assert.throws(() => makeAlphanumeric('hello'), TypeError);
});

test('byte mode uses UTF-8 and counts bytes, not characters', () => {
  const seg = makeBytes('é€');
  assert.equal(seg.numChars, 5);
  assert.deepEqual(Array.from(seg.bits.toBytes()), [0xc3, 0xa9, 0xe2, 0x82, 0xac]);
  assert.equal(makeBytes([0, 255]).bits.toString(), '0000000011111111');
  assert.deepEqual(Array.from(utf8('اردو')), [0xd8, 0xa7, 0xd8, 0xb1, 0xd8, 0xaf, 0xd9, 0x88]);
});

test('mode detection', () => {
  assert.ok(isNumeric('0123'));
  assert.ok(!isNumeric('12 3'));
  assert.ok(isAlphanumeric('HTTPS://EXAMPLE.COM/A-B'));
  assert.ok(!isAlphanumeric('a'));
  assert.equal(bestSingleMode('0300'), MODES.numeric);
  assert.equal(bestSingleMode('PK 0300'), MODES.alphanumeric);
  assert.equal(bestSingleMode('Hello'), MODES.byte);
  assert.equal(bestSingleMode(''), MODES.byte);
});

test('character count field widths per version group', () => {
  const widths = (v) => [MODES.numeric, MODES.alphanumeric, MODES.byte].map((m) => charCountBits(m, v));
  assert.deepEqual(widths(1), [10, 9, 8]);
  assert.deepEqual(widths(9), [10, 9, 8]);
  assert.deepEqual(widths(10), [12, 11, 16]);
  assert.deepEqual(widths(26), [12, 11, 16]);
  assert.deepEqual(widths(27), [14, 13, 16]);
  assert.deepEqual(widths(40), [14, 13, 16]);
});

test('segment bit length includes headers and refuses overflowing counts', () => {
  const seg = makeAlphanumeric('HELLO WORLD');
  assert.equal(segmentsBitLength([seg], 1), 4 + 9 + 61);
  const big = makeBytes('x'.repeat(256));
  assert.equal(segmentsBitLength([big], 9), Infinity);
  assert.equal(segmentsBitLength([big], 10), 4 + 16 + 2048);
});

test('maximum characters match the published capacities', () => {
  const cap = (mode, v, codewords) => maxCharacters(mode, v, codewords * 8);
  // 1-L: 19 data codewords; 1-H: 9; 40-L: 2956; 40-H: 1276.
  assert.deepEqual([cap(MODES.numeric, 1, 19), cap(MODES.alphanumeric, 1, 19), cap(MODES.byte, 1, 19)], [41, 25, 17]);
  assert.deepEqual([cap(MODES.numeric, 1, 9), cap(MODES.alphanumeric, 1, 9), cap(MODES.byte, 1, 9)], [17, 10, 7]);
  assert.deepEqual([cap(MODES.numeric, 40, 2956), cap(MODES.alphanumeric, 40, 2956), cap(MODES.byte, 40, 2956)], [7089, 4296, 2953]);
  assert.deepEqual([cap(MODES.numeric, 40, 1276), cap(MODES.alphanumeric, 40, 1276), cap(MODES.byte, 40, 1276)], [3057, 1852, 1273]);
  assert.equal(maxCharacters(MODES.byte, 1, 4), 0);
});

// Exhaustive search over every way to cut a short string into segments.
function bruteForceBits(text, version) {
  const chars = Array.from(text);
  const memo = new Map();
  const best = (start) => {
    if (start === chars.length) return 0;
    if (memo.has(start)) return memo.get(start);
    let min = Infinity;
    for (let end = start + 1; end <= chars.length; end++) {
      const piece = chars.slice(start, end).join('');
      for (const mode of [MODES.numeric, MODES.alphanumeric, MODES.byte]) {
        let seg;
        try { seg = makeSegment(piece, mode); } catch { continue; }
        min = Math.min(min, segmentsBitLength([seg], version) + best(end));
      }
    }
    memo.set(start, min);
    return min;
  };
  return best(0);
}

test('optimal segmentation matches an exhaustive search', () => {
  const samples = [
    '0123456789', 'abc', 'ABC123', 'abc1234567890123', '1234567890ABCDEFGHIJ',
    'https://wa.me/923000000000', 'WIFI:S:Home;T:WPA;P:12345678;;', 'Tel: 0300 0000000',
    'MECARD:N:X;TEL:03000000000;;', 'A1b2C3d4', 'ÄÖ12345678901234', '12345678901234567890abc',
    'PK36SCBL0000001123456702', 'Rs. 1,250', '',
  ];
  for (const text of samples) {
    for (const version of [1, 10, 27]) {
      const segs = makeOptimalSegments(text, version);
      assert.equal(segmentsBitLength(segs, version), bruteForceBits(text, version), `${text} @ v${version}`);
      assert.equal(segs.map((s) => s.text).join(''), text);
    }
  }
});

test('optimal segmentation switches mode only when it saves bits', () => {
  const kinds = (text) => makeOptimalSegments(text, 1).map((s) => s.mode.name);
  assert.deepEqual(kinds('hello'), ['byte']);
  assert.deepEqual(kinds('12345'), ['numeric']);
  assert.deepEqual(kinds('a1'), ['byte']);
  assert.deepEqual(kinds('a12345678901234567890'), ['byte', 'numeric']);
  assert.deepEqual(makeOptimalSegments('', 1), []);
});
