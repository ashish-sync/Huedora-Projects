/**
 * System-wide rule: no uploaded image may exceed 1 MB.
 *
 * Every image over the limit is re-encoded in the browser before upload,
 * gently: high quality first (0.92 → 0.80) at full size, and only if that is
 * not enough, step the dimensions down a little at a time. Images with
 * transparency (logos, signatures) become WebP so the transparency is kept;
 * opaque images stay JPEG (or WebP if they were WebP).
 *
 * Small images, GIFs (animation), SVGs and non-images pass through untouched.
 * If the browser cannot decode a file, the original is sent and the server
 * applies the same 1 MB rule (Huedora-Projects-Server
 * src/storage/media/enforceImageMaxBytes.js).
 */

export const IMAGE_MAX_BYTES = 1024 * 1024;

const QUALITY_STEPS = [0.92, 0.88, 0.84, 0.8];
const RESIZE_QUALITY = 0.85;
const RESIZE_FACTOR = 0.85;
export const MAX_CANVAS_EDGE = 4096;
const MIN_LONG_EDGE = 640;
const MAX_RESIZE_STEPS = 12;
const DECODE_TIMEOUT_MS = 15_000;
const SKIP_TYPES = /^image\/(gif|svg\+xml)$/i;
const ALPHA_TYPES = /^image\/(png|webp|bmp|x-icon|vnd\.microsoft\.icon|tiff|avif|heic|heif)$/i;

function isBlobLike(value) {
  return typeof Blob !== 'undefined' && value instanceof Blob;
}

/** True for an image file this module would re-encode. */
export function needsImageCompression(file, maxBytes = IMAGE_MAX_BYTES) {
  if (!isBlobLike(file)) return false;
  const type = String(file.type || '').toLowerCase();
  return type.startsWith('image/') && !SKIP_TYPES.test(type) && file.size > maxBytes;
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall back to <img> */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    // Some browsers never fire load/error for formats they cannot read.
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('Timed out reading image'));
    }, DECODE_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image'));
    };
    img.src = url;
  });
}

let canvasSupport;
/** False where canvas cannot encode (e.g. tests, very old browsers): upload the original. */
function canUseCanvas() {
  if (canvasSupport === undefined) {
    try {
      const canvas = document.createElement('canvas');
      canvasSupport = typeof canvas.toBlob === 'function' && Boolean(canvas.getContext('2d'));
    } catch {
      canvasSupport = false;
    }
  }
  return canvasSupport;
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Samples the image at low resolution to see whether any pixel is transparent. */
function hasTransparency(source, width, height) {
  const scale = Math.min(1, 256 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const ctx = makeCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
}

let webpSupport;
function canEncodeWebp() {
  if (webpSupport === undefined) {
    try {
      webpSupport = makeCanvas(1, 1).toDataURL('image/webp').startsWith('data:image/webp');
    } catch {
      webpSupport = false;
    }
  }
  return webpSupport;
}

function outputTypeFor(file, source, width, height) {
  const type = String(file.type || '').toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg') return 'image/jpeg';
  if (ALPHA_TYPES.test(type) && hasTransparency(source, width, height)) {
    return canEncodeWebp() ? 'image/webp' : 'image/png';
  }
  if (type === 'image/webp' && canEncodeWebp()) return 'image/webp';
  return 'image/jpeg';
}

function renamed(name, type) {
  const ext = type === 'image/webp' ? '.webp' : type === 'image/png' ? '.png' : '.jpg';
  const base = String(name || 'image').replace(/\.[^./\\]+$/, '') || 'image';
  return `${base}${ext}`;
}

/**
 * Returns the file unchanged when it is not an image or already ≤ maxBytes;
 * otherwise a re-encoded File ≤ maxBytes (or the smallest version reached).
 * Never throws: on any failure the original file is returned.
 *
 * `drawn` is the canvas the file was just made from, at `drawnQuality`: it saves opening the
 * file again and repeating that first try.
 */
export async function compressImageFile(file, { maxBytes = IMAGE_MAX_BYTES, drawn, drawnQuality } = {}) {
  if (!needsImageCompression(file, maxBytes) || !canUseCanvas()) return file;
  let source;
  try {
    source = drawn || (await decode(file));
    const srcW = source.width || source.naturalWidth;
    const srcH = source.height || source.naturalHeight;
    if (!srcW || !srcH) return file;

    const type = outputTypeFor(file, source, srcW, srcH);
    const lossy = type !== 'image/png';
    let scale = Math.min(1, MAX_CANVAS_EDGE / Math.max(srcW, srcH));
    let best = null;
    let lastSize = 0;

    const attempt = async (quality) => {
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      const canvas = makeCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      if (type === 'image/jpeg') {
        // JPEG has no alpha: paint white behind any transparent edge pixels.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, w, h);
      const blob = await toBlob(canvas, type, quality);
      canvas.width = 0;
      canvas.height = 0;
      if (blob) lastSize = blob.size;
      if (blob && blob.type === type && (!best || blob.size < best.size)) best = blob;
      return Boolean(best && best.size <= maxBytes);
    };

    let done = false;
    let qualities = lossy ? QUALITY_STEPS : [undefined];
    if (drawn && type === file.type && scale === 1) {
      lastSize = file.size;
      const farOver = lastSize > maxBytes * 2.5;
      qualities = lossy && !farOver ? QUALITY_STEPS.filter((q) => q < drawnQuality) : [];
    }
    for (const quality of qualities) {
      // eslint-disable-next-line no-await-in-loop
      if (await attempt(quality)) {
        done = true;
        break;
      }
      // Lowering quality alone roughly halves size at best; far over the
      // limit, go straight to resizing.
      if (lastSize > maxBytes * 2.5) break;
    }
    const resizeQuality = lossy ? RESIZE_QUALITY : undefined;
    let failScale = scale;
    for (let i = 0; !done && i < MAX_RESIZE_STEPS; i += 1) {
      // File size tracks pixel count, so aim straight for the limit (with a
      // little headroom) instead of shrinking blindly: fewer encodes, more pixels kept.
      const aim = lastSize > 0 ? Math.sqrt(maxBytes / lastSize) * 0.97 : RESIZE_FACTOR;
      failScale = scale;
      scale *= Math.min(0.95, Math.max(0.5, aim));
      // eslint-disable-next-line no-await-in-loop
      done = await attempt(resizeQuality);
      if (Math.max(srcW, srcH) * scale <= MIN_LONG_EDGE) break;
    }

    // Overshot well below the limit after resizing: one step back up, so the
    // image keeps as many pixels as the 1 MB budget allows.
    if (done && failScale > scale && best.size < maxBytes * 0.7) {
      // Size grows faster than pixel count (downscaling also smooths fine
      // grain), so a cube root is the safer estimate here.
      const up = Math.min(failScale * 0.98, scale * Math.cbrt((maxBytes * 0.85) / best.size));
      if (up > scale * 1.05) {
        const kept = best;
        scale = up;
        best = null;
        if (!(await attempt(resizeQuality)) || best.size >= file.size) best = kept;
      }
    }

    if (!best || best.size >= file.size) return file;
    return new File([best], renamed(file.name, best.type), {
      type: best.type,
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    source?.close?.();
  }
}

/**
 * Returns a FormData whose image files are each ≤ maxBytes. The original is
 * returned as-is when nothing needs compressing; otherwise a copy with the
 * same field names and order.
 */
export async function compressFormDataImages(formData, { maxBytes = IMAGE_MAX_BYTES } = {}) {
  if (typeof FormData === 'undefined' || !(formData instanceof FormData)) return formData;
  const entries = [...formData.entries()];
  if (!entries.some(([, value]) => needsImageCompression(value, maxBytes))) return formData;
  const next = new FormData();
  for (const [key, value] of entries) {
    if (needsImageCompression(value, maxBytes)) {
      // eslint-disable-next-line no-await-in-loop
      const file = await compressImageFile(value, { maxBytes });
      next.append(key, file, file.name);
    } else if (isBlobLike(value)) {
      next.append(key, value, value.name);
    } else {
      next.append(key, value);
    }
  }
  return next;
}

/** Compress each image in a list of files (FileList or array). */
export async function compressImageFiles(files, options) {
  const list = Array.from(files || []);
  return Promise.all(list.map((file) => compressImageFile(file, options)));
}

/**
 * Wrap window.fetch once so every multipart upload in the app (api(), the
 * public token pages, Client One, support …) has its images compressed to
 * ≤ 1 MB before it leaves the browser. Returns an uninstall function.
 */
export function installImageUploadLimit({ maxBytes = IMAGE_MAX_BYTES } = {}) {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return () => {};
  if (window.fetch.__imageUploadLimit) return () => {};
  const original = window.fetch;
  const wrapped = async function fetchWithImageLimit(input, init) {
    if (init && typeof FormData !== 'undefined' && init.body instanceof FormData) {
      const body = await compressFormDataImages(init.body, { maxBytes });
      if (body !== init.body) return original.call(this, input, { ...init, body });
    }
    return original.call(this, input, init);
  };
  wrapped.__imageUploadLimit = true;
  window.fetch = wrapped;
  return () => {
    if (window.fetch === wrapped) window.fetch = original;
  };
}

/** Read a file as a data URL after applying the 1 MB image rule. */
export async function readImageAsDataUrl(file, options) {
  const ready = await compressImageFile(file, options);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Could not read file'));
    reader.readAsDataURL(ready);
  });
}
