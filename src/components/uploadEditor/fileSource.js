/** Opens a picked file for preview: the same small interface for images and PDFs. */
import { drawTurned, isPdf } from './fileEdits.js';

const fit = (w, h, maxW, maxH) => Math.min(maxW / w, maxH / h, 1.5);

function size(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
  return dpr;
}

/** Longest side kept for the preview. Saving goes back to the original file, at full quality. */
const PREVIEW_EDGE = 1600;

/** A phone photo takes over 100 MB once opened, so only a small copy stays in memory. */
async function previewImage(file) {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = PREVIEW_EDGE / Math.max(full.width, full.height);
  if (scale >= 1) return full;
  try {
    const small = await createImageBitmap(full, {
      resizeWidth: Math.max(1, Math.round(full.width * scale)),
      resizeHeight: Math.max(1, Math.round(full.height * scale)),
      resizeQuality: 'medium',
    });
    full.close?.();
    return small;
  } catch {
    return full; // browsers that can't resize here
  }
}

async function openImage(file) {
  const source = await previewImage(file);
  return {
    pageCount: 1,
    locked: '',
    async draw(canvas, _page, rotate, maxW, maxH) {
      const sideways = rotate % 180 !== 0;
      const w = sideways ? source.height : source.width;
      const h = sideways ? source.width : source.height;
      const scale = fit(w, h, maxW, maxH);
      size(canvas, w * scale, h * scale);
      drawTurned(canvas.getContext('2d'), source, { width: canvas.width, height: canvas.height, rotate });
    },
    close: () => source.close?.(),
  };
}

let pdfjsLoading;
/** The PDF reader is large, so it is only downloaded when someone picks a PDF. */
function loadPdfjs() {
  pdfjsLoading ??= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'),
    import('./pdfAssets.js'),
  ]).then(([pdfjs, { default: Worker }, { PdfAssets }]) => ({ pdfjs, Worker, PdfAssets }));
  pdfjsLoading.catch(() => {
    pdfjsLoading = undefined;
  });
  return pdfjsLoading;
}

const LOCKED = {
  signed: 'This PDF is digitally signed. Changing it would break the signature, so it can only be used as it is.',
  protected: 'This PDF is protected, so it can’t be cropped or rotated here. You can still use it as it is.',
};

const LOCK_PIECE = 1024 * 1024;

/** Signed and protected PDFs say so in plain text inside the file. */
export function pdfLock(bytes) {
  const decoder = new TextDecoder('latin1');
  let found = '';
  // Piece by piece, so a large file is not copied whole; pieces overlap so nothing is split
  for (let at = 0; at < bytes.length; at += LOCK_PIECE) {
    const raw = decoder.decode(bytes.subarray(at, at + LOCK_PIECE + 64));
    if (/\/ByteRange\s*\[/.test(raw)) return LOCKED.signed;
    if (/\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(raw)) found = LOCKED.protected;
  }
  return found;
}

async function openPdf(file) {
  const [buffer, { pdfjs, Worker, PdfAssets }] = await Promise.all([file.arrayBuffer(), loadPdfjs()]);
  const bytes = new Uint8Array(buffer);
  const locked = pdfLock(bytes);
  const port = new Worker();
  const worker = new pdfjs.PDFWorker({ port });
  const task = pdfjs.getDocument({
    data: bytes,
    worker,
    useWorkerFetch: false,
    // Hardening: never compile code from a PDF's fonts (a past PDF.js attack path).
    isEvalSupported: false,
    BinaryDataFactory: PdfAssets,
    cMapUrl: 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'standard_fonts/',
    wasmUrl: 'wasm/',
  });
  const close = () => {
    Promise.resolve(task.destroy())
      .catch(() => {})
      .finally(() => {
        worker.destroy();
        port.terminate();
      });
  };
  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    close();
    if (err?.name === 'PasswordException') return { pageCount: 1, locked: LOCKED.protected, draw: null };
    throw err;
  }
  let drawing = null;
  let shown = null; // the page on screen, upright: turning it needs no new reading of the PDF

  async function readPage(pageIndex, maxW, maxH, isStale) {
    const page = await doc.getPage(pageIndex + 1);
    if (isStale()) return null;
    const base = page.getViewport({ scale: 1 });
    // Large enough for both ways round
    const scale = Math.max(fit(base.width, base.height, maxW, maxH), fit(base.height, base.width, maxW, maxH));
    if (shown?.pageIndex === pageIndex && shown.scale >= scale) return shown;
    const canvas = document.createElement('canvas');
    const dpr = size(canvas, base.width * scale, base.height * scale);
    const job = page.render({ canvas, viewport: page.getViewport({ scale: scale * dpr }) });
    drawing = job;
    await job.promise;
    page.cleanup();
    shown = { pageIndex, scale, canvas, width: base.width, height: base.height };
    return shown;
  }

  return {
    pageCount: doc.numPages,
    locked,
    async draw(canvas, pageIndex, rotate, maxW, maxH, isStale = () => false) {
      drawing?.cancel();
      const ready = await readPage(pageIndex, maxW, maxH, isStale);
      if (!ready || isStale()) return;
      const sideways = rotate % 180 !== 0;
      const w = sideways ? ready.height : ready.width;
      const h = sideways ? ready.width : ready.height;
      const scale = fit(w, h, maxW, maxH);
      size(canvas, w * scale, h * scale);
      drawTurned(canvas.getContext('2d'), ready.canvas, { width: canvas.width, height: canvas.height, rotate });
    },
    close,
  };
}

export const openSource = (file) => (isPdf(file) ? openPdf(file) : openImage(file));
