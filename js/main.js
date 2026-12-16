import { encodeText, CapacityError } from './lib/qr.js';
import { PRESETS, buildPayload } from './lib/presets.js';
import { toSvg, logoArea, logoDamage, maxLogoScale } from './lib/render.js';
import { checkColors, parseHex } from './lib/color.js';
import { DEFAULTS, STORAGE_KEY, normalizeSettings, parseSettings } from './lib/settings.js';
import { downloadName, formatBytes, printAdvice } from './lib/files.js';
import { utf8 } from './lib/segments.js';
import { defaultValues, readFields, renderFields } from './ui/forms.js';
import { canvasToBlob, copyPng, downloadBlob, drawCanvas, loadImageFile } from './ui/export.js';
import { byId, copyText, createToast, debounce } from './ui/dom.js';
import { initTheme } from './ui/theme.js';

initTheme(/** @type {HTMLButtonElement | null} */ (document.getElementById('theme-toggle')));

const $ = (/** @type {string} */ id) => /** @type {any} */ (byId(id));

const ui = {
  picker: $('preset-picker'),
  fields: /** @type {HTMLFormElement} */ ($('fields')),
  contentMessages: $('content-messages'),
  payloadText: $('payload-text'),
  payloadStats: $('payload-stats'),
  options: /** @type {HTMLFormElement} */ ($('options')),
  fg: $('fg'),
  fgText: $('fg-text'),
  bg: $('bg'),
  bgText: $('bg-text'),
  transparent: $('transparent'),
  resetColors: $('reset-colors'),
  margin: $('margin'),
  marginOut: $('margin-out'),
  logoFile: $('logo-file'),
  logoLabel: $('logo-label'),
  logoThumb: $('logo-thumb'),
  logoRemove: $('logo-remove'),
  logoControls: $('logo-controls'),
  logoScale: $('logo-scale'),
  logoScaleOut: $('logo-scale-out'),
  logoSafe: $('logo-safe'),
  logoPadding: $('logo-padding'),
  logoPaddingOut: $('logo-padding-out'),
  autoRaise: $('auto-raise'),
  minVersion: $('min-version'),
  mask: $('mask'),
  mode: $('mode'),
  boost: $('boost'),
  resetAll: $('reset-all'),
  preview: $('preview'),
  previewEmpty: $('preview-empty'),
  badge: $('scan-badge'),
  scanMessages: $('scan-messages'),
  factVersion: $('fact-version'),
  factSize: $('fact-size'),
  factLevel: $('fact-level'),
  factMask: $('fact-mask'),
  factData: $('fact-data'),
  factPrint: $('fact-print'),
  pngSize: $('png-size'),
  downloadPng: $('download-png'),
  downloadSvg: $('download-svg'),
  copyPngBtn: $('copy-png'),
  copySvgBtn: $('copy-svg'),
};

const toast = createToast($('toast'));

function loadSettings() {
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY) ?? '');
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked: settings still apply for this visit.
  }
}

let settings = loadSettings();
/** @type {Record<string, Record<string, any>>} */
const values = {};
/** @type {Set<string>} */
const touched = new Set();
/** @type {null | { dataUrl: string, image: HTMLImageElement, name: string }} */
let logo = null;
/** Latest successful render, used by the export buttons. */
let current = null;

// ---------- Preset picker ----------

for (const [key, preset] of Object.entries(PRESETS)) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'preset';
  input.value = key;
  const span = document.createElement('span');
  span.textContent = preset.label;
  label.append(input, span);
  ui.picker.append(label);
}

function selectPreset(key, focus = false) {
  if (!PRESETS[key]) key = DEFAULTS.preset;
  settings.preset = key;
  values[key] ??= defaultValues(key);
  const radio = ui.picker.querySelector(`input[value="${key}"]`);
  if (radio) radio.checked = true;
  renderFields(ui.fields, key, values[key]);
  if (focus) ui.fields.querySelector('input, textarea, select')?.focus();
  update();
}

ui.picker.addEventListener('change', (e) => {
  const target = /** @type {HTMLInputElement} */ (e.target);
  if (target.name === 'preset') selectPreset(target.value);
});

ui.fields.addEventListener('submit', (e) => e.preventDefault());
const onFieldInput = () => {
  values[settings.preset] = readFields(ui.fields);
  touched.add(settings.preset);
  update();
};
ui.fields.addEventListener('input', debounce(onFieldInput, 120));
ui.fields.addEventListener('change', onFieldInput);

// ---------- Options ----------

for (let v = 0; v <= 40; v++) {
  const opt = document.createElement('option');
  opt.value = String(v);
  opt.textContent = v === 0 ? 'Automatic (smallest)' : `${v} (${v * 4 + 17} × ${v * 4 + 17})`;
  ui.minVersion.append(opt);
}

function syncOptionInputs() {
  const ec = ui.options.querySelector(`input[name="ecLevel"][value="${settings.ecLevel}"]`);
  if (ec) ec.checked = true;
  ui.fg.value = settings.foreground.length === 4 ? expandHex(settings.foreground) : settings.foreground;
  ui.fgText.value = settings.foreground;
  ui.bg.value = settings.background.length === 4 ? expandHex(settings.background) : settings.background;
  ui.bgText.value = settings.background;
  ui.transparent.checked = settings.transparent;
  ui.bg.disabled = settings.transparent;
  ui.bgText.disabled = settings.transparent;
  ui.margin.value = String(settings.margin);
  ui.marginOut.textContent = String(settings.margin);
  ui.logoScale.value = String(Math.round(settings.logoScale * 100));
  ui.logoScaleOut.textContent = `${Math.round(settings.logoScale * 100)}%`;
  ui.logoPadding.value = String(settings.logoPadding);
  ui.logoPaddingOut.textContent = String(settings.logoPadding);
  ui.autoRaise.checked = settings.autoRaise;
  ui.minVersion.value = String(settings.minVersion);
  ui.mask.value = String(settings.mask);
  ui.mode.value = settings.mode;
  ui.boost.checked = settings.boostEcl;
  ui.pngSize.value = String(settings.pngSize);
}

function expandHex(hex) {
  const rgb = parseHex(hex);
  return rgb ? `#${[rgb.r, rgb.g, rgb.b].map((n) => n.toString(16).padStart(2, '0')).join('')}` : '#000000';
}

function setOption(patch) {
  settings = normalizeSettings({ ...settings, ...patch });
  syncOptionInputs();
  saveSettings();
  update();
}

ui.options.addEventListener('submit', (e) => e.preventDefault());
ui.options.addEventListener('change', (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.name === 'ecLevel') setOption({ ecLevel: t.value });
});
ui.fg.addEventListener('input', () => setOption({ foreground: ui.fg.value }));
ui.bg.addEventListener('input', () => setOption({ background: ui.bg.value }));
for (const [text, key] of [[ui.fgText, 'foreground'], [ui.bgText, 'background']]) {
  text.addEventListener('input', () => {
    const value = text.value.trim();
    const ok = parseHex(value) !== null;
    text.setAttribute('aria-invalid', String(!ok));
    if (ok) {
      settings = normalizeSettings({ ...settings, [key]: value.startsWith('#') ? value : `#${value}` });
      (key === 'foreground' ? ui.fg : ui.bg).value = expandHex(settings[key]);
      saveSettings();
      update();
    }
  });
  text.addEventListener('blur', () => {
    text.value = settings[key];
    text.removeAttribute('aria-invalid');
  });
}
ui.transparent.addEventListener('change', () => setOption({ transparent: ui.transparent.checked }));
ui.resetColors.addEventListener('click', () => setOption({ foreground: '#000000', background: '#ffffff', transparent: false }));
ui.margin.addEventListener('input', () => setOption({ margin: Number(ui.margin.value) }));
ui.logoScale.addEventListener('input', () => setOption({ logoScale: Number(ui.logoScale.value) / 100 }));
ui.logoPadding.addEventListener('input', () => setOption({ logoPadding: Number(ui.logoPadding.value) }));
ui.autoRaise.addEventListener('change', () => setOption({ autoRaise: ui.autoRaise.checked }));
ui.minVersion.addEventListener('change', () => setOption({ minVersion: Number(ui.minVersion.value) }));
ui.mask.addEventListener('change', () => setOption({ mask: Number(ui.mask.value) }));
ui.mode.addEventListener('change', () => setOption({ mode: ui.mode.value }));
ui.boost.addEventListener('change', () => setOption({ boostEcl: ui.boost.checked }));
ui.pngSize.addEventListener('change', () => setOption({ pngSize: Number(ui.pngSize.value) }));
ui.resetAll.addEventListener('click', () => {
  settings = normalizeSettings({ preset: settings.preset });
  syncOptionInputs();
  saveSettings();
  update();
  toast('Style options reset');
});

// ---------- Logo ----------

ui.logoFile.addEventListener('change', async () => {
  const file = ui.logoFile.files?.[0];
  ui.logoFile.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    toast('Choose an image under 5 MB');
    return;
  }
  try {
    const { dataUrl, image } = await loadImageFile(file);
    logo = { dataUrl, image, name: file.name };
  } catch (err) {
    toast(err instanceof Error ? err.message : 'Could not load that image');
    return;
  }
  ui.logoThumb.src = logo.dataUrl;
  ui.logoThumb.hidden = false;
  ui.logoRemove.hidden = false;
  ui.logoControls.hidden = false;
  ui.logoLabel.textContent = 'Change image';
  if (settings.autoRaise && settings.ecLevel !== 'H') {
    setOption({ ecLevel: 'H' });
    toast('Error correction set to H for the logo');
  } else {
    update();
  }
});

ui.logoRemove.addEventListener('click', () => {
  logo = null;
  ui.logoThumb.hidden = true;
  ui.logoThumb.removeAttribute('src');
  ui.logoRemove.hidden = true;
  ui.logoControls.hidden = true;
  ui.logoLabel.textContent = 'Choose image';
  ui.logoFile.focus();
  update();
});

// ---------- Rendering ----------

const ICONS = { error: 'i-alert', warn: 'i-alert', info: 'i-info' };

/**
 * @param {HTMLElement} box
 * @param {{ kind: 'error' | 'warn' | 'info', text: string }[]} list
 */
function showMessages(box, list) {
  box.replaceChildren(
    ...list.map(({ kind, text }) => {
      const p = document.createElement('p');
      p.className = `msg msg-${kind}`;
      p.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${ICONS[kind]}"/></svg>`;
      const span = document.createElement('span');
      span.textContent = text;
      p.append(span);
      return p;
    }),
  );
}

function setExportEnabled(on) {
  for (const b of [ui.downloadPng, ui.downloadSvg, ui.copyPngBtn, ui.copySvgBtn]) b.disabled = !on;
}

function showEmpty(text) {
  current = null;
  ui.preview.hidden = true;
  ui.previewEmpty.hidden = false;
  ui.previewEmpty.textContent = text;
  ui.badge.hidden = true;
  for (const el of [ui.factVersion, ui.factSize, ui.factLevel, ui.factMask, ui.factData, ui.factPrint]) el.textContent = '-';
  showMessages(ui.scanMessages, []);
  setExportEnabled(false);
}

const LEVEL_NAMES = { L: 'L (7%)', M: 'M (15%)', Q: 'Q (25%)', H: 'H (30%)' };

function svgOptions(qr, area) {
  return {
    foreground: settings.foreground,
    background: settings.transparent ? 'transparent' : settings.background,
    margin: settings.margin,
    title: `QR code: ${PRESETS[settings.preset].label}`,
    logo: logo && area ? { href: logo.dataUrl, area, padding: settings.logoPadding } : null,
  };
}

function update() {
  const preset = settings.preset;
  const built = buildPayload(preset, values[preset] ?? defaultValues(preset));
  const isTouched = touched.has(preset);

  const contentMsgs = [
    ...built.errors.map((text) => ({ kind: isTouched ? 'error' : 'info', text })),
    ...built.warnings.map((text) => ({ kind: 'warn', text })),
  ];
  showMessages(ui.contentMessages, /** @type {any} */ (contentMsgs));

  ui.payloadText.textContent = built.payload;
  const bytes = utf8(built.payload).length;
  ui.payloadStats.textContent = built.payload ? `(${[...built.payload].length} characters, ${formatBytes(bytes)})` : '';

  if (built.errors.length) {
    showEmpty(built.errors[0]);
    return;
  }

  let qr;
  try {
    qr = encodeText(built.payload, {
      ecLevel: settings.ecLevel,
      minVersion: settings.minVersion || 1,
      mask: settings.mask,
      mode: settings.mode,
      boostEcl: settings.boostEcl,
    });
  } catch (err) {
    if (err instanceof CapacityError) {
      showEmpty(`Too much data for a QR code at level ${settings.ecLevel}. Shorten the content or choose a lower error correction level.`);
      return;
    }
    showEmpty(err instanceof Error ? err.message : 'Could not create the code.');
    return;
  }

  const scanMsgs = [];
  let state = 'ok';
  const worse = (s) => {
    const order = ['ok', 'warn', 'bad'];
    if (order.indexOf(s) > order.indexOf(state)) state = s;
  };

  const colors = checkColors(settings.foreground, settings.transparent ? 'transparent' : settings.background);
  for (const text of colors.problems) {
    scanMsgs.push({ kind: colors.ratio !== null && colors.ratio < 3 ? 'error' : 'warn', text });
    worse(colors.ratio !== null && colors.ratio < 3 ? 'bad' : 'warn');
  }
  if (colors.problems.some((t) => t.includes('inverted'))) worse('bad');

  if (settings.margin < 2) {
    scanMsgs.push({ kind: 'warn', text: 'A quiet zone under 2 modules often fails on busy backgrounds.' });
    worse('warn');
  } else if (settings.margin < 4) {
    scanMsgs.push({ kind: 'info', text: 'The quiet zone is below the standard 4 modules. Fine on a plain light surface.' });
  }

  let area = null;
  ui.logoSafe.textContent = '';
  if (logo) {
    area = logoArea(qr.size, settings.logoScale);
    const safe = maxLogoScale(qr);
    ui.logoSafe.textContent = safe > 0 ? `safe up to ${Math.round(safe * 100)}%` : 'no safe size at this level';
    const damage = area ? logoDamage(qr, area) : null;
    if (damage && !damage.ok) {
      if (damage.functionModules > 0) {
        scanMsgs.push({ kind: 'error', text: 'The logo covers the timing or finder patterns. Make it smaller.' });
      } else {
        scanMsgs.push({
          kind: 'error',
          text: `The logo hides more than error correction can safely rebuild (${Math.round(damage.usage * 100)}% of level ${qr.ecLevel}'s repair budget). ` +
            (safe > 0 ? `Use ${Math.round(safe * 100)}% or less` : 'Remove it') + (qr.ecLevel !== 'H' ? ', or switch to level H.' : '.'),
        });
      }
      worse('bad');
    } else if (damage) {
      scanMsgs.push({ kind: 'info', text: `The logo uses ${Math.round(damage.usage * 100)}% of the error correction repair budget.` });
      if (damage.alignmentModules > 0) {
        scanMsgs.push({ kind: 'warn', text: 'The logo covers an alignment pattern. Most phones still read it; test before printing.' });
        worse('warn');
      }
    }
  }

  if (qr.version >= 25) {
    scanMsgs.push({ kind: 'warn', text: `Version ${qr.version} is very dense. Print it large, or shorten the content (a short link helps).` });
    worse('warn');
  }
  if (settings.mask !== -1) {
    scanMsgs.push({ kind: 'info', text: `Mask ${qr.mask} is fixed. Automatic picks the pattern that is easiest to scan.` });
  }
  if (qr.ecLevel !== qr.requestedEcLevel) {
    scanMsgs.push({ kind: 'info', text: `Raised to level ${qr.ecLevel} at no cost: the code stays the same size.` });
  }

  const svg = toSvg(qr, svgOptions(qr, area));
  ui.preview.innerHTML = svg;
  ui.preview.hidden = false;
  ui.previewEmpty.hidden = true;
  ui.preview.setAttribute('aria-label', `QR code, version ${qr.version}, holding: ${built.payload.slice(0, 120)}`);

  const total = qr.size + settings.margin * 2;
  const advice = printAdvice(total);
  ui.factVersion.textContent = String(qr.version);
  ui.factSize.textContent = `${qr.size} × ${qr.size}`;
  ui.factLevel.textContent = LEVEL_NAMES[qr.ecLevel];
  ui.factMask.textContent = String(qr.mask);
  ui.factData.textContent = `${Math.round((qr.dataBits / qr.capacityBits) * 100)}%`;
  ui.factData.title = `${Math.ceil(qr.dataBits / 8)} of ${qr.capacityBits / 8} data bytes; segments: ${qr.segments.map((s) => `${s.mode} ${s.numChars}`).join(', ') || 'none'}`;
  ui.factPrint.textContent = `${advice.sideCm} cm`;

  showMessages(ui.scanMessages, /** @type {any} */ (scanMsgs));
  ui.badge.hidden = false;
  ui.badge.dataset.state = state;
  ui.badge.textContent = state === 'ok' ? 'Ready to scan' : state === 'warn' ? 'Check before printing' : 'May not scan';
  setExportEnabled(true);

  const label = Object.values(values[preset] ?? {}).find((v) => typeof v === 'string' && v.trim()) ?? '';
  current = { qr, area, payload: built.payload, preset, label: preset === 'wifi' ? values.wifi?.ssid ?? '' : label };
}

// ---------- Export ----------

function pngCanvas() {
  if (!current) return null;
  return drawCanvas(current.qr, {
    foreground: settings.foreground,
    background: settings.transparent ? 'transparent' : settings.background,
    margin: settings.margin,
    logo: logo && current.area ? { image: logo.image, area: current.area, padding: settings.logoPadding } : null,
  }, settings.pngSize);
}

function svgFile() {
  if (!current) return '';
  const opts = { ...svgOptions(current.qr, current.area), size: settings.pngSize };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${toSvg(current.qr, opts)}\n`;
}

async function downloadPng() {
  const canvas = pngCanvas();
  if (!canvas || !current) return;
  try {
    const blob = await canvasToBlob(canvas);
    downloadBlob(blob, downloadName(current.preset, current.label, 'png'));
    toast(`PNG saved (${canvas.width} × ${canvas.width}, ${formatBytes(blob.size)})`);
  } catch {
    toast('Could not create the PNG in this browser');
  }
}

function downloadSvg() {
  if (!current) return;
  const blob = new Blob([svgFile()], { type: 'image/svg+xml' });
  downloadBlob(blob, downloadName(current.preset, current.label, 'svg'));
  toast(`SVG saved (${formatBytes(blob.size)})`);
}

ui.downloadPng.addEventListener('click', downloadPng);
ui.downloadSvg.addEventListener('click', downloadSvg);
ui.copySvgBtn.addEventListener('click', async () => {
  const ok = await copyText(svgFile());
  toast(ok ? 'SVG code copied' : 'Copy failed. Use the SVG download instead.');
});
ui.copyPngBtn.addEventListener('click', async () => {
  const canvas = pngCanvas();
  if (!canvas) return;
  const ok = await copyPng(canvasToBlob(canvas));
  toast(ok ? 'Image copied. Paste it into a document or chat.' : 'This browser cannot copy images. Use the PNG download.');
});

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  if (e.shiftKey) downloadSvg();
  else downloadPng();
});

// ---------- Start ----------

syncOptionInputs();
selectPreset(settings.preset);
