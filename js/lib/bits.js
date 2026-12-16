// A growable list of bits, written most significant bit first.

export class BitBuffer {
  constructor() {
    this.bits = [];
  }

  get length() {
    return this.bits.length;
  }

  /** Append the lowest `length` bits of `value`, high bit first. */
  append(value, length) {
    if (!Number.isInteger(length) || length < 0 || length > 31) {
      throw new RangeError('Bit length must be an integer from 0 to 31');
    }
    if (!Number.isInteger(value) || value < 0 || value >>> length !== 0) {
      throw new RangeError(`Value ${value} does not fit in ${length} bits`);
    }
    for (let i = length - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
    return this;
  }

  appendBuffer(other) {
    for (const bit of other.bits) this.bits.push(bit);
    return this;
  }

  /** Pack into bytes; the last byte is padded with zero bits. */
  toBytes() {
    const out = new Uint8Array(Math.ceil(this.bits.length / 8));
    this.bits.forEach((bit, i) => {
      if (bit) out[i >>> 3] |= 0x80 >>> (i & 7);
    });
    return out;
  }

  toString() {
    return this.bits.join('');
  }
}
