import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPenalty, blockPenalty, finderLikePenalty, balancePenalty, penaltyScore } from '../js/lib/penalty.js';

const grid = (rows) => {
  const size = rows.length;
  return { size, modules: Uint8Array.from(rows.join('').split(''), Number) };
};

test('rule 1: runs of five or more in rows and columns', () => {
  // A checkerboard has no runs.
  const checker = grid(['10101', '01010', '10101', '01010', '10101']);
  assert.equal(runPenalty(checker.modules, checker.size), 0);
  // One row of 5 dark: 3 points. Columns are alternating except where noted.
  const g = grid(['11111', '01010', '10101', '01010', '10101']);
  assert.equal(runPenalty(g.modules, g.size), 3);
  // A run of 7 scores 3 + 2.
  const h = grid(['1111111', '0101010', '1010101', '0101010', '1010101', '0101010', '1010101']);
  assert.equal(runPenalty(h.modules, h.size), 5);
  // All light 5x5: 5 rows + 5 columns, 3 each.
  const blank = grid(['00000', '00000', '00000', '00000', '00000']);
  assert.equal(runPenalty(blank.modules, blank.size), 30);
});

test('rule 2: every 2x2 block of one colour, overlaps included', () => {
  const g = grid(['110', '110', '000']);
  // Only the top-left 2x2 is one colour.
  assert.equal(blockPenalty(g.modules, g.size), 3);
  const blank = grid(['000', '000', '000']);
  assert.equal(blockPenalty(blank.modules, blank.size), 12);
});

test('rule 3: finder-like pattern with four light modules on one side', () => {
  const row = '00001011101';
  const g = grid([row, ...Array.from({ length: 10 }, (_, i) => (i % 2 ? '10101010101' : '01010101010'))]);
  // The row pattern counts; the alternating rows below do not form it.
  assert.equal(finderLikePenalty(g.modules, g.size), 40);
});

test('rule 3: the edge of the symbol counts as light', () => {
  const pad = (s) => s.padEnd(11, '1');
  const rows = [pad('1011101'), ...Array.from({ length: 10 }, () => '11111111111')];
  // Pattern touches the left edge and is followed by dark modules: the
  // outside area supplies the four light modules.
  const g = grid(rows);
  assert.equal(finderLikePenalty(g.modules, g.size), 40);
  const dark = grid(Array.from({ length: 11 }, () => '11111111111'));
  assert.equal(finderLikePenalty(dark.modules, dark.size), 0);
});

test('rule 3: no penalty when dark modules surround the pattern closely', () => {
  const g = grid(['11011101011', ...Array.from({ length: 10 }, () => '11111111111')]);
  assert.equal(finderLikePenalty(g.modules, g.size), 0);
});

test('rule 4: 10 points per full 5% step away from half dark', () => {
  const make = (dark, total) => Uint8Array.from({ length: total }, (_, i) => (i < dark ? 1 : 0));
  assert.equal(balancePenalty(make(50, 100), 10), 0);
  assert.equal(balancePenalty(make(55, 100), 10), 0);
  assert.equal(balancePenalty(make(56, 100), 10), 10);
  assert.equal(balancePenalty(make(39, 100), 10), 20);
  assert.equal(balancePenalty(make(100, 100), 10), 90);
  assert.equal(balancePenalty(make(0, 100), 10), 90);
});

test('the total adds the four rules', () => {
  const g = grid(['11111', '01010', '10101', '01010', '10101']);
  const s = penaltyScore(g.modules, g.size);
  assert.equal(s.total, s.rule1 + s.rule2 + s.rule3 + s.rule4);
  assert.equal(s.rule1, 3);
});
