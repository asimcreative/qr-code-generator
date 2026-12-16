// A small reader for test round trips: it undoes the mask, walks the
// zigzag, de-interleaves the blocks and parses the segments back to text.
// It does no error correction, so it only reads clean symbols.

import { blockLayout, dataCodewords, totalCodewords } from '../js/lib/tables.js';
import { MASKS } from '../js/lib/matrix.js';
import { ALPHANUMERIC_CHARSET, versionGroup } from '../js/lib/segments.js';

export function readCodewords(qr) {
  const s = qr.size;
  const bits = [];
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < s; vert++) {
      const y = upward ? s - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (qr.reserved[y * s + x]) continue;
        bits.push(qr.get(x, y) ^ (MASKS[qr.mask](x, y) ? 1 : 0));
      }
    }
  }
  const bytes = [];
  for (let i = 0; i + 8 <= totalCodewords(qr.version) * 8; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  }
  return bytes;
}

export function deinterleave(codewords, version, level) {
  const blocks = [];
  for (const g of blockLayout(version, level)) {
    for (let i = 0; i < g.count; i++) blocks.push({ data: [], ecc: [], dataLength: g.dataLength, eccLength: g.eccLength });
  }
  let k = 0;
  const maxData = Math.max(...blocks.map((b) => b.dataLength));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.dataLength) b.data.push(codewords[k++]);
  for (let i = 0; i < blocks[0].eccLength; i++) for (const b of blocks) b.ecc.push(codewords[k++]);
  return blocks;
}

export function parseData(bytes, version) {
  const bits = bytes.flatMap((b) => Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1));
  let pos = 0;
  const read = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = (v << 1) | (bits[pos++] ?? 0);
    return v;
  };
  const g = versionGroup(version);
  const chunks = [];
  const raw = [];
  while (pos + 4 <= bits.length) {
    const mode = read(4);
    if (mode === 0) break;
    if (mode === 1) {
      let n = read([10, 12, 14][g]);
      let out = '';
      while (n >= 3) { out += String(read(10)).padStart(3, '0'); n -= 3; }
      if (n === 2) out += String(read(7)).padStart(2, '0');
      if (n === 1) out += String(read(4));
      chunks.push(out);
    } else if (mode === 2) {
      let n = read([9, 11, 13][g]);
      let out = '';
      while (n >= 2) { const v = read(11); out += ALPHANUMERIC_CHARSET[Math.floor(v / 45)] + ALPHANUMERIC_CHARSET[v % 45]; n -= 2; }
      if (n === 1) out += ALPHANUMERIC_CHARSET[read(6)];
      chunks.push(out);
    } else if (mode === 4) {
      const n = read([8, 16, 16][g]);
      const b = [];
      for (let i = 0; i < n; i++) b.push(read(8));
      raw.push(...b);
      chunks.push(new TextDecoder().decode(Uint8Array.from(b)));
    } else {
      throw new Error(`Unexpected mode indicator ${mode}`);
    }
  }
  return chunks.join('');
}

/** Read the text back out of an encoded symbol. */
export function readText(qr) {
  const blocks = deinterleave(readCodewords(qr), qr.version, qr.ecLevel);
  const data = blocks.flatMap((b) => b.data);
  if (data.length !== dataCodewords(qr.version, qr.ecLevel)) throw new Error('Wrong data length');
  return parseData(data, qr.version);
}

/** Matrix rows as hex strings, padded to whole nibbles (fixture format). */
export function hexRows(qr) {
  const rows = [];
  for (let y = 0; y < qr.size; y++) {
    let bits = '';
    for (let x = 0; x < qr.size; x++) bits += qr.get(x, y) ? '1' : '0';
    bits = bits.padEnd(Math.ceil(bits.length / 4) * 4, '0');
    let hex = '';
    for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    rows.push(hex);
  }
  return rows;
}
