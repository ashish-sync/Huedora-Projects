/**
 * Crop and rotate for files picked for upload. Nothing here touches the screen.
 *
 * An edit is { rotate: 0|90|180|270, crop: { x, y, w, h } }. The crop is in fractions of the page as
 * the user sees it, after rotating, measured from its top-left corner.
 */
import { MAX_CANVAS_EDGE, compressImageFile } from '../../shared/imageCompression.js';

export const FULL = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
export const NO_EDIT = Object.freeze({ rotate: 0, crop: FULL });
/** Smallest crop, as a fraction of each side. */
export const MIN_CROP = 0.05;
/** Phones cannot draw canvases larger than about this many pixels. */
const MAX_PIXELS = 16_000_000;
const SAVE_QUALITY = 0.92;
const IMAGE_RE = /^image\/(jpe?g|png|webp|bmp)$/i;

export const isPdf = (file) =>
  /^application\/(x-)?pdf$/i.test(file?.type || '') || (!file?.type && /\.pdf$/i.test(file?.name || ''));
export const isEditableFile = (file) => Boolean(file?.size) && (isPdf(file) || IMAGE_RE.test(file?.type || ''));

const same = (a, b) => Math.abs(a - b) < 0.0005;
export const isCropped = (crop) =>
  Boolean(crop) && !(same(crop.x, 0) && same(crop.y, 0) && same(crop.w, 1) && same(crop.h, 1));
export const isEdited = (edit) => Boolean(edit) && (edit.rotate % 360 !== 0 || isCropped(edit.crop));

const turns = (degrees) => ((degrees % 360) + 360) % 360;

/** The same area after the page is turned clockwise by a multiple of 90°. */
export function turnCrop(crop, degrees) {
  let c = crop;
  for (let left = turns(degrees) / 90; left > 0; left -= 1) c = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w };
  return c;
}

export const turnEdit = (edit, degrees) => ({
  rotate: turns(edit.rotate + degrees),
  crop: turnCrop(edit.crop, degrees),
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Move one edge, one corner or the whole frame.
 * @param {string} grip 'move', or any of the letters n, e, s, w
 */
export function dragCrop(crop, grip, dx, dy) {
  if (grip === 'move') {
    return { ...crop, x: clamp(crop.x + dx, 0, 1 - crop.w), y: clamp(crop.y + dy, 0, 1 - crop.h) };
  }
  let { x, y } = crop;
  let right = x + crop.w;
  let bottom = y + crop.h;
  if (grip.includes('w')) x = clamp(x + dx, 0, right - MIN_CROP);
  if (grip.includes('e')) right = clamp(right + dx, x + MIN_CROP, 1);
  if (grip.includes('n')) y = clamp(y + dy, 0, bottom - MIN_CROP);
  if (grip.includes('s')) bottom = clamp(bottom + dy, y + MIN_CROP, 1);
  return { x, y, w: right - x, h: bottom - y };
}

/** Draws an image turned clockwise. Width and height are its full size after turning. */
export function drawTurned(ctx, source, { width, height, rotate, left = 0, top = 0 }) {
  const sideways = rotate % 180 !== 0;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(width / 2 - left, height / 2 - top);
  ctx.rotate((rotate * Math.PI) / 180);
  const w = sideways ? height : width;
  const h = sideways ? width : height;
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.restore();
}

async function editImage(file, edit) {
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const sideways = edit.rotate % 180 !== 0;
    const fullW = sideways ? source.height : source.width;
    const fullH = sideways ? source.width : source.height;
    const scale = Math.min(
      1,
      Math.sqrt(MAX_PIXELS / (fullW * edit.crop.w * fullH * edit.crop.h)),
      MAX_CANVAS_EDGE / Math.max(fullW * edit.crop.w, fullH * edit.crop.h),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(fullW * edit.crop.w * scale));
    canvas.height = Math.max(1, Math.round(fullH * edit.crop.h * scale));
    const ctx = canvas.getContext('2d');
    const type = /png|webp/i.test(file.type) ? file.type : 'image/jpeg';
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    drawTurned(ctx, source, {
      width: fullW * scale,
      height: fullH * scale,
      rotate: edit.rotate,
      left: fullW * edit.crop.x * scale,
      top: fullH * edit.crop.y * scale,
    });
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, SAVE_QUALITY));
    if (!blob) throw new Error('Could not save the edited image');
    // Browsers that cannot write WebP give PNG instead: keep the name and the content in step
    const ext = { 'image/png': '.png', 'image/webp': '.webp' }[blob.type] || '.jpg';
    const keepsName = blob.type === file.type || (/jpe?g/i.test(file.type) && blob.type === 'image/jpeg');
    const name = keepsName ? file.name : `${file.name.replace(/\.[^./\\]+$/, '') || 'image'}${ext}`;
    const edited = new File([blob], name, { type: blob.type, lastModified: Date.now() });
    return await compressImageFile(edited, { drawn: canvas, drawnQuality: SAVE_QUALITY });
  } finally {
    source.close?.();
  }
}

/** Rotates and crops PDF pages in place: text stays text, and quality does not change. */
export async function editPdfBytes(bytes, edits) {
  const { PDFDocument, degrees } = await import('pdf-lib');
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  pdf.getPages().forEach((page, i) => {
    const edit = edits[i];
    if (!isEdited(edit)) return;
    const total = turns(page.getRotation().angle + edit.rotate);
    if (isCropped(edit.crop)) {
      const media = page.getMediaBox();
      const crop = page.getCropBox();
      const left = Math.max(media.x, crop.x);
      const bottom = Math.max(media.y, crop.y);
      const width = Math.min(media.x + media.width, crop.x + crop.width) - left;
      const height = Math.min(media.y + media.height, crop.y + crop.height) - bottom;
      // Back to the page as stored, before any turning; PDF measures from the bottom-left
      const c = turnCrop(edit.crop, -total);
      page.setCropBox(left + c.x * width, bottom + (1 - c.y - c.h) * height, c.w * width, c.h * height);
    }
    page.setRotation(degrees(total));
  });
  return pdf.save();
}

/** @param {object[]} edits one per page (an image has one page) */
export async function applyEdits(file, edits) {
  if (!edits?.some(isEdited)) return file;
  if (!isPdf(file)) return editImage(file, edits[0]);
  const bytes = await editPdfBytes(await file.arrayBuffer(), edits);
  return new File([bytes], file.name, { type: 'application/pdf', lastModified: Date.now() });
}
