import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXP, LOG, mul, div, pow2 } from '../js/lib/gf256.js';
import { generatorPolynomial, computeEcc } from '../js/lib/reed-solomon.js';

const hex = (s) => Uint8Array.from(s.trim().split(/\s+/), (h) => parseInt(h, 16));
const toHex = (a) => Array.from(a, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

test('exp and log tables are inverse and cover every non-zero element', () => {
  const seen = new Set();
  for (let i = 0; i < 255; i++) {
    seen.add(EXP[i]);
    assert.equal(LOG[EXP[i]], i);
  }
  assert.equal(seen.size, 255);
  assert.ok(!seen.has(0));
  assert.equal(EXP[8], 0x1d); // 2^8 reduced by 0x11D
  assert.equal(EXP[255], 1);
});

test('multiplication and division', () => {
  assert.equal(mul(0, 77), 0);
  assert.equal(mul(1, 77), 77);
  assert.equal(mul(2, 0x80), 0x1d);
  assert.equal(mul(0x53, 0xca), mul(0xca, 0x53));
  for (const [a, b] of [[3, 7], [200, 99], [255, 255], [17, 1]]) {
    assert.equal(div(mul(a, b), b), a);
  }
  assert.equal(div(0, 5), 0);
  assert.throws(() => div(5, 0), RangeError);
  assert.equal(pow2(0), 1);
  assert.equal(pow2(255), 1);
  assert.equal(pow2(-1), EXP[254]);
});

test('generator polynomial of degree 7 matches the published table', () => {
  // Exponents from ISO/IEC 18004 Annex A: x^7 + a^87 x^6 + a^229 x^5 + a^146 x^4
  // + a^149 x^3 + a^238 x^2 + a^102 x + a^21
  const exps = [87, 229, 146, 149, 238, 102, 21];
  assert.deepEqual(Array.from(generatorPolynomial(7)), exps.map((e) => EXP[e]));
});

test('generator polynomial of degree 10 matches the published table', () => {
  const exps = [251, 67, 46, 61, 118, 70, 64, 94, 32, 45];
  assert.deepEqual(Array.from(generatorPolynomial(10)), exps.map((e) => EXP[e]));
});

test('rejects bad degrees', () => {
  assert.throws(() => generatorPolynomial(0), RangeError);
  assert.throws(() => generatorPolynomial(256), RangeError);
  assert.throws(() => generatorPolynomial(2.5), RangeError);
});

test('ISO/IEC 18004 Annex I example: "01234567" at 1-M', () => {
  const data = hex('10 20 0C 56 61 80 EC 11 EC 11 EC 11 EC 11 EC 11');
  assert.equal(toHex(computeEcc(data, 10)), 'A5 24 D4 C1 ED 36 C7 87 2C 55');
});

test('"HELLO WORLD" at 1-M gives the well known error correction bytes', () => {
  const data = hex('20 5B 0B 78 D1 72 DC 4D 43 40 EC 11 EC 11 EC 11');
  assert.deepEqual(
    Array.from(computeEcc(data, 10)),
    [196, 35, 39, 119, 235, 215, 231, 226, 93, 23],
  );
});

test('a full codeword (data + ecc) is divisible by the generator', () => {
  // Evaluating the codeword polynomial at every generator root gives zero.
  const data = Uint8Array.from({ length: 40 }, (_, i) => (i * 37 + 11) & 0xff);
  const degree = 22;
  const code = [...data, ...computeEcc(data, degree)];
  for (let r = 0; r < degree; r++) {
    const x = pow2(r);
    let acc = 0;
    for (const c of code) acc = mul(acc, x) ^ c;
    assert.equal(acc, 0, `root 2^${r}`);
  }
});

test('all-zero data gives all-zero ecc', () => {
  assert.deepEqual(Array.from(computeEcc(new Uint8Array(9), 17)), new Array(17).fill(0));
});
