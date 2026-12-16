// Arithmetic in GF(256) as used by QR codes: the field built on the
// primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D), with generator 2.

export const PRIMITIVE = 0x11d;

/** EXP[i] = 2^i for i in 0..509 (doubled so products never need a modulo). */
export const EXP = new Uint8Array(512);
/** LOG[x] = i such that 2^i = x, for x in 1..255. LOG[0] is unused. */
export const LOG = new Uint8Array(256);

(function buildTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= PRIMITIVE;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

/** Multiply two field elements. */
export function mul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

/** Divide a by b (b must not be 0). */
export function div(a, b) {
  if (b === 0) throw new RangeError('Division by zero in GF(256)');
  if (a === 0) return 0;
  return EXP[(LOG[a] + 255 - LOG[b]) % 255];
}

/** 2 raised to the power n. */
export function pow2(n) {
  return EXP[((n % 255) + 255) % 255];
}
