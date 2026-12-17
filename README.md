# QR Code Generator: free online QR code generator with WiFi, WhatsApp and vCard

QR Code Generator is a free, open-source QR code generator for businesses, shops and anyone who needs a scannable code, and it runs entirely in your browser. Make QR codes for website links, WiFi networks, WhatsApp chats, contact cards (vCard), calls, SMS, email, UPI payments, bank details (IBAN) and map locations. Choose error correction L, M, Q or H, set colours, add a logo, and download a PNG or SVG. The QR encoder is written from scratch in plain JavaScript with no libraries, and it is tested module by module against reference symbols. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Live demo:** https://asimcreative.github.io/qr-code-generator/

**Run locally:** `git clone https://github.com/asimcreative/qr-code-generator.git && cd qr-code-generator && npx serve .`

[![CI](https://github.com/asimcreative/qr-code-generator/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/qr-code-generator/actions/workflows/ci.yml) ![License: MIT](https://img.shields.io/badge/license-MIT-00a67d) ![No build step](https://img.shields.io/badge/build-none-00a67d) ![Dependencies: 0](https://img.shields.io/badge/dependencies-0-00a67d) ![Tests: node --test](https://img.shields.io/badge/tests-node%20--test-00a67d)

![QR Code Generator with the Website preset, a QR code preview with version, mask and print size, and the style and error correction options](docs/screenshot.png)

## Features

- **Presets that fill in the format for you:**
  - **Website:** adds `https://` when you leave it out and warns about plain `http://`.
  - **WiFi:** the `WIFI:T:WPA;S:...;P:...;;` format phones understand, with correct escaping of `; , : \ "` and hidden network support. Guests scan to join without typing the password.
  - **WhatsApp:** `https://wa.me/` click-to-chat links with an optional message. Local Pakistani numbers such as `0300 0000000` become `923000000000` automatically.
  - **Contact (vCard 3.0):** name, company, job title, mobile, work phone, email, website, address and a note, escaped properly so commas and semicolons do not break the card.
  - **Call, SMS, Email** and **Location** (`geo:`) links.
  - **UPI pay:** `upi://pay?pa=name@bank&pn=...&am=...&cu=INR` links for UPI apps.
  - **Bank details:** account title, bank, IBAN (checked with the mod-97 test, Pakistani `PK` format included), amount in PKR and a reference, as readable text customers can copy.
- **A real encoder:** numeric, alphanumeric and byte (UTF-8) modes, with an optimiser that mixes modes for the smallest code. Versions 1 to 40, error correction L/M/Q/H with Reed-Solomon, all eight masks scored with the ISO/IEC 18004 penalty rules.
- **Logo-safe area:** add your logo in the middle. The tool clears the modules under it and works out, block by block, how much of the error correction budget the logo uses, so it can tell you the largest safe logo size. It never lets a logo cover the finder or timing patterns.
- **Scan checks:** warnings for low contrast, inverted (light on dark) colours, a thin quiet zone, oversized logos and very dense codes, plus a "print at least" size.
- **Colours:** any code and background colour, or a transparent background.
- **Downloads:** PNG at 256 to 4096 px (crisp, whole pixels per module) and SVG for print. Copy the image or the SVG code to the clipboard.
- **Advanced:** pick a minimum version, a fixed mask, single-mode or byte-only encoding, and raise error correction for free when the code would not grow.
- **Private:** no server, no tracking, no network requests. Only your style choices are saved, in `localStorage` on your device; WiFi passwords and contact details are never stored.
- Dark and light themes, responsive down to 360px, keyboard accessible, high contrast and reduced motion support.

## Examples

| Preset | What goes into the code |
| --- | --- |
| Website | `https://www.asimsaleem.dev` |
| WiFi | `WIFI:T:WPA;S:Cafe\;Guest;P:chai-and-samosa;;` |
| WhatsApp | `https://wa.me/923000000000?text=Salam!%20I%20want%20to%20order` |
| Call | `tel:+923000000000` |
| SMS | `SMSTO:+923000000000:Hello` |
| UPI | `upi://pay?pa=shop@okbank&pn=Chai%20Shop&am=150.00&cu=INR` |
| Location | `geo:24.8607,67.0011` |

A contact card looks like this (lines end in CRLF):

```text
BEGIN:VCARD
VERSION:3.0
N:Saleem;Asim;;;
FN:Asim Saleem
TEL;TYPE=CELL:+923000000000
EMAIL;TYPE=INTERNET:hello@example.com
END:VCARD
```

## Use the encoder in your own code

The modules in `js/lib/` are plain ES modules with no dependencies, and work in browsers and Node.js 20+.

```js
import { encodeText } from './js/lib/qr.js';
import { toSvg } from './js/lib/render.js';
import { wifiPayload } from './js/lib/presets.js';

const { payload } = wifiPayload({ ssid: 'Home', password: 'correct horse' });
const qr = encodeText(payload, { ecLevel: 'Q' });

console.log(qr.version, qr.size, qr.mask); // 4 33 7
console.log(qr.get(0, 0));                 // 1 = dark module at column 0, row 0
const svg = toSvg(qr, { foreground: '#0b3d2e', margin: 4 });
```

`encodeText(text, options)` options:

| Option | Default | Meaning |
| --- | --- | --- |
| `ecLevel` | `'M'` | `'L'`, `'M'`, `'Q'` or `'H'` |
| `mode` | `'optimal'` | `'optimal'` (mixed modes), `'auto'` (one mode), `'numeric'`, `'alphanumeric'` or `'byte'` |
| `minVersion` / `maxVersion` | `1` / `40` | Range of versions to try; `version` fixes one |
| `mask` | `-1` | `-1` picks the best mask, `0` to `7` forces one |
| `boostEcl` | `false` | Raise the level when the data still fits the same version |

It throws a `CapacityError` (a `RangeError`) when the data does not fit.

## Run locally

ES modules do not load from `file://`, so serve the folder over HTTP:

```bash
git clone https://github.com/asimcreative/qr-code-generator.git
cd qr-code-generator
npm start            # runs: npx serve .
```

Any static server works, for example `python -m http.server`. There is nothing to install or build.

Run the tests (Node.js 20 or newer, no dependencies):

```bash
npm test
```

## How it is tested

- **Reference matrices:** 28 symbols covering versions 1 to 40, all four levels, all eight masks and all three modes (including UTF-8 Urdu text) are compared module by module with output from a widely used reference encoder, stored in `tests/fixtures/`.
- **Published values:** the ISO/IEC 18004 Annex I example (`01234567` at 1-M), generator polynomials, the full format and version information tables, data capacities and alignment pattern positions for every version.
- **Round trips:** a small reader in `tests/helpers.js` undoes the mask, walks the zigzag and de-interleaves the blocks to read text back from every version and level.
- **The optimiser** is checked against an exhaustive search over every way to split short strings into segments.
- **Penalty rules, presets, IBAN checks, colour contrast, logo damage and SVG output** each have their own tests.

During development, codes were also decoded with an independent decoder: 300 random codes and 100 codes with a logo at the largest recommended size all read back correctly.

## FAQ

### Is this QR code generator free?

Yes. It is free and open source under the MIT License, with no sign-up, no watermark and no tracking.

### How do I make a QR code for my WiFi?

Choose the WiFi preset and enter the network name, password and security type (tick Hidden network if needed). The code uses the `WIFI:` format phone cameras understand, so guests scan it to join without typing the password.

### How do I make a WhatsApp QR code?

Choose the WhatsApp preset, enter the number and an optional message. The code holds a `wa.me` click-to-chat link; a local Pakistani number such as `0300 0000000` becomes `923000000000`.

### Do these QR codes expire?

No. These are static QR codes: the content is inside the code, not behind a redirect, so they work for as long as the print lasts.

### Why does this tool pick a different mask than another generator?

The standard describes the penalty rules in words, and encoders read rule 3 (finder-like patterns) and rule 4 (dark balance) slightly differently. Any of the eight masks gives a valid code; the chosen one just scores lowest under the rules used here. You can fix a mask in Advanced.

### How big can my logo be?

It depends on the level and the data. The tool counts the codewords under the logo in each Reed-Solomon block and keeps the damage to 75% of what that block can repair, leaving room for print and camera errors. Level H allows the biggest logo, roughly a quarter to a third of the width.

### Should I use a light code on a dark background?

Avoid it. Many scanner apps only look for dark modules on a light background. The tool warns you if the colours are inverted or the contrast is low.

### Can a bank app pay from the bank details code?

No. It is readable text with the account title, IBAN and amount. Use the UPI preset for UPI apps.

### Is Kanji mode supported?

No. Text in other scripts (Urdu, Arabic, Chinese, emoji) is stored as UTF-8 in byte mode, which current phone cameras read correctly.

## Project structure

```text
index.html          the page
css/style.css       styles (dark and light)
js/main.js          page wiring
js/lib/             encoder, presets and helpers (no DOM, unit tested)
js/ui/              DOM helpers: forms, export, theme
tests/              node:test suites and reference fixtures
```

## License

[MIT](LICENSE). QR Code is a registered trademark of DENSO WAVE INCORPORATED.

---

Built by [Asim Saleem](https://www.asimsaleem.dev)
