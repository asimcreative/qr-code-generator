// Reed-Solomon error correction codewords for QR codes.

import { EXP, LOG, mul } from './gf256.js';

const generatorCache = new Map();

/**
 * Coefficients of the generator polynomial (x - 2^0)(x - 2^1)...(x - 2^(degree-1)),
 * highest power first, with the leading 1 left out. Length = degree.
 */
export function generatorPolynomial(degree) {
  if (!Number.isInteger(degree) || degree < 1 || degree > 255) {
    throw new RangeError('Degree must be an integer from 1 to 255');
  }
  const cached = generatorCache.get(degree);
  if (cached) return cached;

  // Start with the polynomial "1" and multiply by (x - 2^i) each round.
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = mul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = mul(root, 2);
  }
  generatorCache.set(degree, result);
  return result;
}

/**
 * Error correction codewords for one block of data: the remainder of
 * data(x) * x^degree divided by the generator polynomial.
 */
export function computeEcc(data, degree) {
  const gen = generatorPolynomial(degree);
  const rem = new Uint8Array(degree);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[degree - 1] = 0;
    if (factor !== 0) {
      const lf = LOG[factor];
      for (let j = 0; j < degree; j++) {
        if (gen[j] !== 0) rem[j] ^= EXP[LOG[gen[j]] + lf];
      }
    }
  }
  return rem;
}
