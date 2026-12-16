import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHex, toHex, luminance, contrastRatio, checkColors } from '../js/lib/color.js';

test('hex parsing', () => {
  assert.deepEqual(parseHex('#000'), { r: 0, g: 0, b: 0 });
  assert.deepEqual(parseHex('ff8800'), { r: 255, g: 136, b: 0 });
  assert.deepEqual(parseHex(' #0A1b2C '), { r: 10, g: 27, b: 44 });
  assert.equal(parseHex('#12345'), null);
  assert.equal(parseHex('red'), null);
  assert.equal(parseHex(undefined), null);
  assert.equal(toHex({ r: 10, g: 27, b: 44 }), '#0a1b2c');
});

test('luminance and contrast follow WCAG', () => {
  assert.equal(luminance({ r: 0, g: 0, b: 0 }), 0);
  assert.equal(luminance({ r: 255, g: 255, b: 255 }), 1);
  assert.equal(contrastRatio(parseHex('#000'), parseHex('#fff')), 21);
  assert.equal(contrastRatio(parseHex('#777'), parseHex('#777')), 1);
  assert.equal(contrastRatio(parseHex('#767676'), parseHex('#fff')).toFixed(2), '4.54');
});

test('colour checks', () => {
  assert.deepEqual(checkColors('#000000', '#ffffff'), { ok: true, ratio: 21, problems: [] });
  const inverted = checkColors('#ffffff', '#000000');
  assert.equal(inverted.ok, false);
  assert.match(inverted.problems[0], /inverted/);
  assert.match(checkColors('#bbbbbb', '#ffffff').problems[0], /only/);
  assert.match(checkColors('#888888', '#ffffff').problems[0], /may scan/);
  assert.equal(checkColors('#0b6e4f', '#ffffff').ok, true);
  assert.equal(checkColors('#000000', 'transparent').ok, true);
  assert.equal(checkColors('#eeeeee', 'transparent').ok, false);
  assert.equal(checkColors('nope', '#fff').ok, false);
  assert.equal(checkColors('#000', 'nope').ok, false);
});
