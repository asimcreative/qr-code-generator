import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeText, encodeBytes, encodeSegments, buildDataCodewords, addErrorCorrection, CapacityError, toRows } from '../js/lib/qr.js';
import { makeNumeric, makeBytes, makeAlphanumeric } from '../js/lib/segments.js';
import { penaltyScore } from '../js/lib/penalty.js';
import { readText, hexRows, readCodewords } from './helpers.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/reference-matrices.json', import.meta.url), 'utf8'));

test('reference matrices: every module matches', () => {
  assert.ok(fixtures.length >= 25);
  for (const f of fixtures) {
    const qr = encodeText(f.text, { mode: f.mode, ecLevel: f.ecLevel, version: f.version, mask: f.mask });
    assert.equal(qr.version, f.version);
    assert.equal(qr.size, f.version * 4 + 17);
    assert.deepEqual(hexRows(qr), f.rows, `${f.version}-${f.ecLevel} mask ${f.mask}: ${f.text.slice(0, 30)}`);
  }
});

test('reference matrices cover every level, mask, mode and the version extremes', () => {
  assert.deepEqual([...new Set(fixtures.map((f) => f.ecLevel))].sort(), ['H', 'L', 'M', 'Q']);
  assert.deepEqual([...new Set(fixtures.map((f) => f.mask))].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...new Set(fixtures.map((f) => f.mode))].sort(), ['alphanumeric', 'byte', 'numeric']);
  const versions = fixtures.map((f) => f.version);
  assert.ok(versions.includes(1) && versions.includes(7) && versions.includes(40));
});

test('ISO example "01234567" at 1-M: data and error correction codewords', () => {
  const data = buildDataCodewords([makeNumeric('01234567')], 1, 'M');
  const hex = (a) => Array.from(a, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  assert.equal(hex(data), '10 20 0C 56 61 80 EC 11 EC 11 EC 11 EC 11 EC 11');
  const all = addErrorCorrection(data, 1, 'M');
  assert.equal(hex(all.subarray(16)), 'A5 24 D4 C1 ED 36 C7 87 2C 55');
});

test('interleaving takes one codeword from each block in turn', () => {
  // 5-Q: blocks of 15, 15, 16, 16 data codewords.
  const data = Uint8Array.from({ length: 62 }, (_, i) => i);
  const out = addErrorCorrection(data, 5, 'Q');
  assert.equal(out.length, 134);
  assert.deepEqual(Array.from(out.subarray(0, 8)), [0, 15, 30, 46, 1, 16, 31, 47]);
  // After the 15th round only the two long blocks have data left.
  assert.deepEqual(Array.from(out.subarray(60, 62)), [45, 61]);
});

test('terminator and padding fill the capacity exactly', () => {
  const data = buildDataCodewords([makeAlphanumeric('HELLO WORLD')], 1, 'Q');
  assert.equal(data.length, 13);
  assert.deepEqual(Array.from(data), [0x20, 0x5b, 0x0b, 0x78, 0xd1, 0x72, 0xdc, 0x4d, 0x43, 0x40, 0xec, 0x11, 0xec]);
  // A message that fills the capacity gets a short or no terminator.
  const full = buildDataCodewords([makeBytes('x'.repeat(17))], 1, 'L');
  assert.equal(full.length, 19);
});

test('round trip: every version and level reads back the same text', () => {
  const sample = 'Assalam o Alaikum! 0300 0000000 https://example.com/order?id=42 ';
  for (const level of ['L', 'M', 'Q', 'H']) {
    for (let v = 1; v <= 40; v++) {
      const qr = encodeText(sample.slice(0, 7), { ecLevel: level, version: v });
      assert.equal(readText(qr), sample.slice(0, 7), `${v}-${level}`);
    }
  }
});

test('round trip with mixed modes and Unicode', () => {
  const texts = [
    'HELLO WORLD', '01234567', 'https://www.asimsaleem.dev/projects', 'اردو: سلام 123456789012',
    'Price: PKR 1,250 only — 12345678901234567890', '😀 emoji', 'a', '', 'WIFI:T:WPA;S:Cafe;P:p@ss\\;word;;',
  ];
  for (const t of texts) {
    for (const mode of ['optimal', 'auto']) {
      const qr = encodeText(t, { mode, ecLevel: 'M' });
      assert.equal(readText(qr), t, `${mode}: ${t}`);
    }
  }
});

test('picks the smallest version that fits', () => {
  assert.equal(encodeText('x'.repeat(17), { ecLevel: 'L' }).version, 1);
  assert.equal(encodeText('x'.repeat(18), { ecLevel: 'L' }).version, 2);
  assert.equal(encodeText('1'.repeat(41), { ecLevel: 'L' }).version, 1);
  assert.equal(encodeText('1'.repeat(42), { ecLevel: 'L' }).version, 2);
  assert.equal(encodeText('A'.repeat(25), { ecLevel: 'L' }).version, 1);
  assert.equal(encodeText('x'.repeat(2953), { ecLevel: 'L' }).version, 40);
  assert.equal(encodeText('abc', { minVersion: 5 }).version, 5);
});

test('mixed modes can need a smaller version than one mode', () => {
  const text = 'order-' + '1234567890'.repeat(4);
  const single = encodeText(text, { mode: 'auto', ecLevel: 'H' });
  const mixed = encodeText(text, { mode: 'optimal', ecLevel: 'H' });
  assert.ok(mixed.version < single.version);
  assert.deepEqual(mixed.segments.map((s) => s.mode), ['byte', 'numeric']);
});

test('too much data throws a capacity error with details', () => {
  assert.throws(() => encodeText('x'.repeat(2954), { ecLevel: 'L' }), (e) => {
    assert.ok(e instanceof CapacityError);
    assert.ok(e instanceof RangeError);
    assert.equal(e.capacityBits, 2956 * 8);
    return true;
  });
  assert.throws(() => encodeText('x'.repeat(20), { version: 1 }), CapacityError);
});

test('boosting raises the level when the data still fits the same version', () => {
  const plain = encodeText('HELLO', { ecLevel: 'L' });
  const boosted = encodeText('HELLO', { ecLevel: 'L', boostEcl: true });
  assert.equal(plain.ecLevel, 'L');
  assert.equal(boosted.ecLevel, 'H');
  assert.equal(boosted.requestedEcLevel, 'L');
  assert.equal(boosted.version, plain.version);
  // 17 bytes fill 1-L, so there is no room to boost.
  assert.equal(encodeText('x'.repeat(17), { ecLevel: 'L', boostEcl: true }).ecLevel, 'L');
});

test('the automatic mask is the one with the lowest penalty', () => {
  for (const text of ['HELLO WORLD', 'https://example.com', 'x'.repeat(100)]) {
    const qr = encodeText(text);
    assert.equal(qr.penalties.length, 8);
    assert.equal(qr.penalties[qr.mask], Math.min(...qr.penalties));
    assert.equal(penaltyScore(qr.modules, qr.size).total, qr.penalties[qr.mask]);
  }
});

test('a fixed mask is used as given', () => {
  for (let mask = 0; mask < 8; mask++) {
    const qr = encodeText('mask test', { mask });
    assert.equal(qr.mask, mask);
    assert.equal(readText(qr), 'mask test');
  }
});

test('forced modes and raw bytes', () => {
  assert.equal(encodeText('123', { mode: 'byte' }).segments[0].mode, 'byte');
  assert.equal(encodeText('123', { mode: 'alphanumeric' }).segments[0].mode, 'alphanumeric');
  assert.throws(() => encodeText('abc', { mode: 'numeric' }), TypeError);
  assert.throws(() => encodeText('abc', { mode: 'kanji' }), RangeError);
  const qr = encodeBytes([0x00, 0xff, 0x10]);
  assert.equal(readCodewords(qr)[0] >> 4, 0x4);
  assert.equal(encodeSegments([], { ecLevel: 'H' }).version, 1);
});

test('option checks', () => {
  assert.throws(() => encodeText('a', { ecLevel: 'X' }), RangeError);
  assert.throws(() => encodeText('a', { minVersion: 0 }), RangeError);
  assert.throws(() => encodeText('a', { minVersion: 10, maxVersion: 5 }), RangeError);
  assert.throws(() => encodeText('a', { mask: 8 }), RangeError);
  assert.throws(() => encodeText(42), TypeError);
});

test('toRows and get agree', () => {
  const qr = encodeText('rows');
  const rows = toRows(qr);
  assert.equal(rows.length, qr.size);
  assert.equal(rows[3][5], qr.get(5, 3));
  // Top-left finder corner is dark, the separator is light.
  assert.equal(qr.get(0, 0), 1);
  assert.equal(qr.get(7, 7), 0);
});
