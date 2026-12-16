import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeText } from '../js/lib/qr.js';
import {
  moduleCodewordMap, codewordBlocks, logoArea, logoDamage, maxLogoScale, forEachDarkRun, pathData, toSvg,
  escapeXml, moduleScale, isAlignmentModule,
} from '../js/lib/render.js';
import { totalCodewords, rawDataModules } from '../js/lib/tables.js';
import { readCodewords } from './helpers.js';

test('module to codeword map covers every codeword with 8 modules', () => {
  for (const v of [1, 2, 7, 14, 40]) {
    const qr = encodeText('map', { version: v });
    const map = moduleCodewordMap(qr);
    const counts = new Map();
    for (const c of map) if (c >= 0) counts.set(c, (counts.get(c) ?? 0) + 1);
    assert.equal(counts.size, totalCodewords(v));
    assert.ok([...counts.values()].every((n) => n === 8));
    const free = map.reduce((n, c) => n + (c >= 0 ? 1 : 0), 0);
    assert.equal(rawDataModules(v) - free, rawDataModules(v) % 8);
  }
});

test('the map agrees with the codewords read from the symbol', () => {
  const qr = encodeText('HELLO WORLD', { ecLevel: 'Q', mask: 6 });
  const map = moduleCodewordMap(qr);
  const firstModules = [];
  map.forEach((c, i) => { if (c === 0) firstModules.push(i); });
  assert.equal(firstModules.length, 8);
  assert.equal(readCodewords(qr)[0], 0x20);
});

test('codeword owners follow the interleaving order', () => {
  const { owner, blocks } = codewordBlocks(5, 'Q');
  assert.equal(blocks.length, 4);
  assert.equal(owner.length, 134);
  assert.deepEqual(owner.slice(0, 8), [0, 1, 2, 3, 0, 1, 2, 3]);
  assert.deepEqual(owner.slice(60, 64), [2, 3, 0, 1]);
});

test('logo area is centred with matching parity', () => {
  assert.equal(logoArea(21, 0), null);
  assert.deepEqual(logoArea(21, 0.2), { x: 8, y: 8, w: 5, h: 5 });
  assert.deepEqual(logoArea(25, 0.3), { x: 8, y: 8, w: 9, h: 9 });
  const a = logoArea(177, 1);
  assert.equal(a.w, 71);
  assert.equal(a.x * 2 + a.w, 177);
});

test('logo damage counts codewords per block', () => {
  const qr = encodeText('https://example.com', { ecLevel: 'H' });
  const small = logoDamage(qr, logoArea(qr.size, 0.1));
  assert.ok(small.ok);
  assert.ok(small.damagedCodewords > 0);
  assert.equal(small.perBlock.reduce((n, b) => n + b.damaged, 0), small.damagedCodewords);
  const huge = logoDamage(qr, logoArea(qr.size, 0.4));
  assert.equal(huge.ok, false);
  assert.ok(huge.usage > 1);
});

test('a logo may never cover the timing pattern', () => {
  const qr = encodeText('a', { ecLevel: 'H', version: 1 });
  const d = logoDamage(qr, { x: 6, y: 6, w: 9, h: 9 });
  assert.ok(d.functionModules > 0);
  assert.equal(d.ok, false);
});

test('covering the centre alignment pattern is reported but allowed', () => {
  const qr = encodeText('x'.repeat(40), { ecLevel: 'H', version: 7 });
  assert.ok(isAlignmentModule(7, 22, 22));
  assert.ok(!isAlignmentModule(7, 3, 3));
  const d = logoDamage(qr, logoArea(qr.size, 0.12));
  assert.ok(d.alignmentModules > 0);
  assert.equal(d.functionModules, 0);
});

test('higher error correction allows a larger logo', () => {
  const text = 'https://www.asimsaleem.dev/contact';
  const scales = ['L', 'M', 'Q', 'H'].map((l) => maxLogoScale(encodeText(text, { ecLevel: l, version: 4 })));
  for (let i = 1; i < scales.length; i++) assert.ok(scales[i] >= scales[i - 1], scales.join());
  assert.ok(scales[3] >= 0.25);
  const qr = encodeText(text, { ecLevel: 'H', version: 4 });
  assert.ok(logoDamage(qr, logoArea(qr.size, maxLogoScale(qr))).ok);
});

test('dark runs cover every dark module once', () => {
  const qr = encodeText('runs');
  let dark = 0;
  forEachDarkRun(qr, (x, y, len) => {
    for (let i = 0; i < len; i++) assert.equal(qr.get(x + i, y), 1);
    assert.ok(x + len === qr.size || qr.get(x + len, y) === 0);
    dark += len;
  });
  assert.equal(dark, qr.modules.reduce((a, b) => a + b, 0));
});

test('dark runs skip the logo area', () => {
  const qr = encodeText('skip', { ecLevel: 'H' });
  const area = logoArea(qr.size, 0.2);
  forEachDarkRun(qr, (x, y, len) => {
    for (let i = 0; i < len; i++) {
      const inside = x + i >= area.x && x + i < area.x + area.w && y >= area.y && y < area.y + area.h;
      assert.equal(inside, false);
    }
  }, area);
});

test('path data uses one rectangle per run, offset by the quiet zone', () => {
  const qr = encodeText('a', { version: 1 });
  const d = pathData(qr, 4);
  assert.ok(d.startsWith('M4 4h7v1h-7z'));
  assert.ok(pathData(qr, 0).startsWith('M0 0h7v1h-7z'));
});

test('svg document', () => {
  const qr = encodeText('svg');
  const svg = toSvg(qr, { foreground: '#123456', background: '#ffffff', margin: 2, size: 300, title: 'Menu <card> & "more"' });
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 25" width="300" height="300"'));
  assert.match(svg, /<title>Menu &lt;card&gt; &amp; &quot;more&quot;<\/title>/);
  assert.match(svg, /<rect width="25" height="25" fill="#ffffff"\/>/);
  assert.match(svg, /<path fill="#123456" d="M2 2h7v1h-7z/);
  assert.ok(svg.endsWith('</svg>'));
  const clear = toSvg(qr, { background: 'transparent' });
  assert.ok(!clear.includes('<rect'));
  assert.ok(!toSvg(qr).split('>')[0].includes('width='));
});

test('svg with a logo', () => {
  const qr = encodeText('logo', { ecLevel: 'H' });
  const area = logoArea(qr.size, 0.2);
  const svg = toSvg(qr, { margin: 4, logo: { href: 'data:image/png;base64,AAAA', area, padding: 0.5 } });
  assert.match(svg, /<image href="data:image\/png;base64,AAAA" x="12.5" y="12.5" width="4" height="4"/);
  assert.ok(!toSvg(qr, { logo: { area } }).includes('<image'));
});

test('escaping and module scale', () => {
  assert.equal(escapeXml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  const qr = encodeText('scale', { version: 1 });
  assert.equal(moduleScale(qr, 4, 290), 10);
  assert.equal(moduleScale(qr, 4, 10), 1);
});
