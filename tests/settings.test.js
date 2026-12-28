import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, normalizeSettings, parseSettings, clampInt } from '../js/lib/settings.js';
import { slugify, downloadName, printAdvice, formatBytes } from '../js/lib/files.js';

test('defaults when nothing is saved', () => {
  assert.deepEqual(normalizeSettings(null), { ...DEFAULTS });
  assert.deepEqual(parseSettings('not json'), { ...DEFAULTS });
  assert.deepEqual(parseSettings('{}'), { ...DEFAULTS });
});

test('keeps valid values and fixes bad ones', () => {
  const s = normalizeSettings({
    preset: 'wifi', ecLevel: 'H', foreground: ' #0B6E4F ', background: 'pink', transparent: true,
    margin: 99, pngSize: 2048, logoScale: 0.9, logoPadding: -3, autoRaise: false, minVersion: '7',
    mask: 12, mode: 'kanji', boostEcl: false,
  });
  assert.equal(s.preset, 'wifi');
  assert.equal(s.ecLevel, 'H');
  assert.equal(s.foreground, '#0b6e4f');
  assert.equal(s.background, DEFAULTS.background);
  assert.equal(s.transparent, true);
  assert.equal(s.margin, 10);
  assert.equal(s.pngSize, 2048);
  assert.equal(s.logoScale, 0.3);
  assert.equal(s.logoPadding, 0);
  assert.equal(s.autoRaise, false);
  assert.equal(s.minVersion, 7);
  assert.equal(s.mask, 7);
  assert.equal(s.mode, 'optimal');
  assert.equal(s.boostEcl, false);
  assert.equal(normalizeSettings({ preset: 'nope', pngSize: 300 }).preset, 'url');
  assert.equal(normalizeSettings({ pngSize: 300 }).pngSize, 1024);
});

test('clampInt', () => {
  assert.equal(clampInt('3.6', 0, 10, 1), 4);
  assert.equal(clampInt('x', 0, 10, 1), 1);
  assert.equal(clampInt(-5, 0, 10, 1), 0);
});

test('slugs and download names', () => {
  assert.equal(slugify('https://www.asimsaleem.dev/projects?x=1'), 'asimsaleem-dev-projects-x-1');
  assert.equal(slugify('Café Wi-Fi  Guest!'), 'cafe-wi-fi-guest');
  assert.equal(slugify('اردو'), '');
  assert.equal(slugify('a'.repeat(100), 10), 'aaaaaaaaaa');
  assert.equal(downloadName('wifi', 'Home Network', 'png'), 'qr-wifi-home-network.png');
  assert.equal(downloadName('text', '', 'svg'), 'qr-text.svg');
});

test('print advice', () => {
  assert.deepEqual(printAdvice(29), { sideCm: 3, moduleMm: 1.03 });
  assert.equal(printAdvice(29, 10).sideCm, 2);
  assert.equal(printAdvice(185, 30).sideCm, 9.3);
  assert.equal(printAdvice(29, 300).sideCm, 30);
});

test('byte sizes', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(3 * 1024 * 1024), '3.00 MB');
  assert.equal(formatBytes(1024 * 1024 - 1), '1.00 MB');
  assert.equal(formatBytes(1024 * 1024 - 52), '1023.9 KB');
});
