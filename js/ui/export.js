// PNG drawing and file downloads.

import { forEachDarkRun } from '../lib/render.js';

/**
 * Draw the code on a canvas of exactly `pixels` square. Modules get a whole
 * number of pixels each so edges stay sharp; spare pixels widen the border.
 *
 * @param {ReturnType<import('../lib/qr.js').encodeText>} qr
 * @param {{ foreground: string, background: string, margin: number,
 *   logo: null | { image: HTMLImageElement, area: { x: number, y: number, w: number, h: number }, padding: number } }} opts
 * @param {number} pixels
 */
export function drawCanvas(qr, opts, pixels) {
  const total = qr.size + opts.margin * 2;
  const scale = Math.max(1, Math.floor(pixels / total));
  const side = Math.max(pixels, total * scale);
  const offset = Math.floor((side - total * scale) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  if (opts.background !== 'transparent') {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, side, side);
  }
  ctx.fillStyle = opts.foreground;
  const skip = opts.logo ? opts.logo.area : null;
  forEachDarkRun(qr, (x, y, len) => {
    ctx.fillRect(offset + (x + opts.margin) * scale, offset + (y + opts.margin) * scale, len * scale, scale);
  }, skip);

  if (opts.logo && opts.logo.image) {
    const { image, area, padding } = opts.logo;
    const pad = Math.max(0, Math.min(padding, area.w / 3));
    const box = (area.w - pad * 2) * scale;
    const left = offset + (area.x + opts.margin + pad) * scale;
    const top = offset + (area.y + opts.margin + pad) * scale;
    const iw = image.naturalWidth || box;
    const ih = image.naturalHeight || box;
    const fit = Math.min(box / iw, box / ih);
    const w = iw * fit;
    const h = ih * fit;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, left + (box - w) / 2, top + (box - h) / 2, w, h);
  }
  return canvas;
}

/** @param {HTMLCanvasElement} canvas */
export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the PNG'))), 'image/png');
  });
}

/**
 * @param {Blob} blob
 * @param {string} name
 */
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Put a PNG on the clipboard where the browser allows it.
 * @param {Promise<Blob>} blob
 * @returns {Promise<boolean>}
 */
export async function copyPng(blob) {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined' || !window.isSecureContext) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Read an image file into a data URL and a decoded image.
 * @param {File} file
 * @returns {Promise<{ dataUrl: string, image: HTMLImageElement }>}
 */
export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const image = new Image();
      image.onload = () => resolve({ dataUrl, image });
      image.onerror = () => reject(new Error('That file is not an image this browser can show'));
      image.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
