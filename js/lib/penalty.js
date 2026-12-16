// Mask penalty rules from ISO/IEC 18004 section 7.8.3. The mask with the
// lowest total is the easiest for scanners to read.

export const PENALTY = { RUN: 3, BLOCK: 3, FINDER_LIKE: 40, BALANCE: 10 };

/** Runs of five or more same-coloured modules in a row or column. */
export function runPenalty(modules, size) {
  let score = 0;
  for (let horizontal = 0; horizontal < 2; horizontal++) {
    for (let a = 0; a < size; a++) {
      let run = 1;
      let prev = horizontal ? modules[a * size] : modules[a];
      for (let b = 1; b <= size; b++) {
        const cur = b < size ? (horizontal ? modules[a * size + b] : modules[b * size + a]) : -1;
        if (cur === prev) {
          run++;
        } else {
          if (run >= 5) score += PENALTY.RUN + (run - 5);
          run = 1;
          prev = cur;
        }
      }
    }
  }
  return score;
}

/** Every 2x2 block of one colour (blocks may overlap). */
export function blockPenalty(modules, size) {
  let score = 0;
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y * size + x];
      if (c === modules[y * size + x + 1] && c === modules[(y + 1) * size + x] && c === modules[(y + 1) * size + x + 1]) {
        score += PENALTY.BLOCK;
      }
    }
  }
  return score;
}

const FINDER = [1, 0, 1, 1, 1, 0, 1];

/**
 * Dark-light-dark-dark-dark-light-dark (1:1:3:1:1) with four light modules
 * before or after it. Outside the symbol counts as light (the quiet zone).
 */
export function finderLikePenalty(modules, size) {
  let count = 0;
  const at = (horizontal, line, i) => {
    if (i < 0 || i >= size) return 0;
    return horizontal ? modules[line * size + i] : modules[i * size + line];
  };
  const lightRun = (horizontal, line, from, to) => {
    for (let i = from; i < to; i++) if (at(horizontal, line, i)) return false;
    return true;
  };
  for (let horizontal = 0; horizontal < 2; horizontal++) {
    for (let line = 0; line < size; line++) {
      for (let i = 0; i + 6 < size; i++) {
        let match = true;
        for (let k = 0; k < 7 && match; k++) match = at(horizontal, line, i + k) === FINDER[k];
        if (!match) continue;
        if (lightRun(horizontal, line, i - 4, i) || lightRun(horizontal, line, i + 7, i + 11)) count++;
      }
    }
  }
  return count * PENALTY.FINDER_LIKE;
}

/** 10 points for every full 5% step the dark share is away from 50%. */
export function balancePenalty(modules, size) {
  const total = size * size;
  let dark = 0;
  for (let i = 0; i < total; i++) dark += modules[i];
  const k = Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1);
  return k * PENALTY.BALANCE;
}

export function penaltyScore(modules, size) {
  const rule1 = runPenalty(modules, size);
  const rule2 = blockPenalty(modules, size);
  const rule3 = finderLikePenalty(modules, size);
  const rule4 = balancePenalty(modules, size);
  return { rule1, rule2, rule3, rule4, total: rule1 + rule2 + rule3 + rule4 };
}
