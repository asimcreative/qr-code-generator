# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-12-16

### Added

- QR encoder written from scratch: numeric, alphanumeric and byte (UTF-8)
  modes, a mixed-mode optimiser, versions 1 to 40, error correction levels
  L, M, Q and H with Reed-Solomon, and automatic mask selection with the four
  ISO/IEC 18004 penalty rules.
- Presets for text, website, WiFi, WhatsApp, vCard contact, call, SMS, email,
  UPI payment, bank details with IBAN validation, and map location.
  Pakistani phone numbers are converted to international format.
- Logo in the middle with a per-block check of the error correction budget,
  the largest safe logo size, and an option to switch to level H.
- Scan checks for contrast, inverted colours, quiet zone, logo size and very
  dense codes, plus a minimum print size.
- Custom colours, transparent background, quiet zone from 0 to 10 modules.
- PNG download from 256 to 4096 px, SVG download, copy image and copy SVG.
- Advanced options: minimum version, fixed mask, encoding mode and free
  error correction boost.
- Dark and light themes, responsive layout down to 360px, keyboard and screen
  reader support, high contrast and reduced motion support.
- Unit tests with `node:test`, including 28 reference matrices compared
  module by module, published ISO values and round-trip reads.
