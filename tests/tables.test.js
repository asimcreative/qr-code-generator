import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  symbolSize, alignmentPositions, rawDataModules, totalCodewords, remainderBits,
  dataCodewords, blockLayout, eccCodewordsPerBlock, blockCount, EC_LEVELS,
} from '../js/lib/tables.js';

// Data codewords per version (1..40) for each level, ISO/IEC 18004 Table 7.
const DATA_CODEWORDS = {"L":[19,34,55,80,108,136,156,194,232,274,324,370,428,461,523,589,647,721,795,861,932,1006,1094,1174,1276,1370,1468,1531,1631,1735,1843,1955,2071,2191,2306,2434,2566,2702,2812,2956],"M":[16,28,44,64,86,108,124,154,182,216,254,290,334,365,415,453,507,563,627,669,714,782,860,914,1000,1062,1128,1193,1267,1373,1455,1541,1631,1725,1812,1914,1992,2102,2216,2334],"Q":[13,22,34,48,62,76,88,110,132,154,180,206,244,261,295,325,367,397,445,485,512,568,614,664,718,754,808,871,911,985,1033,1115,1171,1231,1286,1354,1426,1502,1582,1666],"H":[9,16,26,36,46,60,66,86,100,122,140,158,180,197,223,253,283,313,341,385,406,442,464,514,538,596,628,661,701,745,793,845,901,961,986,1054,1096,1142,1222,1276]};

// Alignment pattern centres per version (1..40), ISO/IEC 18004 Annex E.
const ALIGNMENT = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]];

test('symbol sizes', () => {
  assert.equal(symbolSize(1), 21);
  assert.equal(symbolSize(7), 45);
  assert.equal(symbolSize(40), 177);
  assert.throws(() => symbolSize(0), RangeError);
  assert.throws(() => symbolSize(41), RangeError);
  assert.throws(() => symbolSize(1.5), RangeError);
});

test('data codewords match the standard for every version and level', () => {
  for (const level of EC_LEVELS) {
    for (let v = 1; v <= 40; v++) {
      assert.equal(dataCodewords(v, level), DATA_CODEWORDS[level][v - 1], `${v}-${level}`);
    }
  }
});

test('alignment pattern positions match the standard for every version', () => {
  for (let v = 1; v <= 40; v++) {
    assert.deepEqual(alignmentPositions(v), ALIGNMENT[v - 1], `version ${v}`);
  }
});

test('total codewords and remainder bits', () => {
  assert.equal(totalCodewords(1), 26);
  assert.equal(totalCodewords(7), 196);
  assert.equal(totalCodewords(40), 3706);
  assert.equal(rawDataModules(1), 208);
  const remainders = { 1: 0, 2: 7, 6: 7, 7: 0, 14: 3, 20: 3, 21: 4, 27: 4, 28: 3, 34: 3, 35: 0, 40: 0 };
  for (const [v, bits] of Object.entries(remainders)) assert.equal(remainderBits(Number(v)), bits, `version ${v}`);
});

test('block layouts add up to the total for every version and level', () => {
  for (const level of EC_LEVELS) {
    for (let v = 1; v <= 40; v++) {
      const layout = blockLayout(v, level);
      const blocks = layout.reduce((n, g) => n + g.count, 0);
      const total = layout.reduce((n, g) => n + g.count * (g.dataLength + g.eccLength), 0);
      const data = layout.reduce((n, g) => n + g.count * g.dataLength, 0);
      assert.equal(blocks, blockCount(v, level));
      assert.equal(total, totalCodewords(v));
      assert.equal(data, dataCodewords(v, level));
      assert.ok(layout.every((g) => g.eccLength === eccCodewordsPerBlock(v, level)));
    }
  }
});

test('known block layouts', () => {
  assert.deepEqual(blockLayout(5, 'Q'), [
    { count: 2, dataLength: 15, eccLength: 18 },
    { count: 2, dataLength: 16, eccLength: 18 },
  ]);
  assert.deepEqual(blockLayout(1, 'H'), [{ count: 1, dataLength: 9, eccLength: 17 }]);
  assert.deepEqual(blockLayout(40, 'H'), [
    { count: 20, dataLength: 15, eccLength: 30 },
    { count: 61, dataLength: 16, eccLength: 30 },
  ]);
});

test('rejects unknown levels', () => {
  assert.throws(() => dataCodewords(1, 'X'), RangeError);
  assert.equal(EC_LEVELS.length, 4);
});
