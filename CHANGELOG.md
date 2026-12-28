# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- File sizes just under 1 MB, such as 1,048,575 bytes, showed as `1024.0 KB`. They now show as `1.00 MB`.
- Location preset: a very small coordinate such as `0.0000001` was written as `1e-7`, which map apps do not read. It is now written in plain decimal form.

## 1.0.1 - 2026-12-21

### Fixed

- WhatsApp, call and SMS presets: a number written as `+92 0300 0000000` (with the leading 0 kept after the country code) or `+44 (0)20 ...` now gives a working link. Before, the extra 0 stayed in, so the QR code opened a number that does not exist, with no warning.
- Website preset (and the website field of a contact card): an address with a port but no `https://`, such as `example.com:8080/menu`, now gets `https://` like any other address. Before, `example.com:` was taken for a link type, so the QR code held an address that phones do not open.
- Email preset: characters such as `&`, `?`, `%` and `#` before the @ are now encoded, so an address like `r&d@example.com` reaches the mail app complete. An address with a link tail (`hello@example.com?subject=Hi`) is reported as invalid instead of giving a broken link.

## 1.0.0 - 2026-12-16

### Added

- QR encoder written from scratch: numeric, alphanumeric and byte (UTF-8) modes, a mixed-mode optimiser, versions 1 to 40, error correction levels L, M, Q and H with Reed-Solomon, and automatic mask selection with the four ISO/IEC 18004 penalty rules.
- Presets for text, website, WiFi, WhatsApp, vCard contact, call, SMS, email, UPI payment, bank details with IBAN validation, and map location. Pakistani phone numbers are converted to international format.
- Logo in the middle with a per-block check of the error correction budget, the largest safe logo size, and an option to switch to level H.
- Scan checks for contrast, inverted colours, quiet zone, logo size and very dense codes, plus a minimum print size.
- Custom colours, transparent background, quiet zone from 0 to 10 modules.
- PNG download from 256 to 4096 px, SVG download, copy image and copy SVG.
- Advanced options: minimum version, fixed mask, encoding mode and free error correction boost.
- Dark and light themes, responsive layout down to 360px, keyboard and screen reader support, high contrast and reduced motion support.
- Unit tests with `node:test`, including 28 reference matrices compared module by module, published ISO values and round-trip reads.
