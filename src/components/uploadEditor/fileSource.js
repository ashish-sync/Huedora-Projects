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

async function openImage(file) {
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' });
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

/** Signed and protected PDFs say so in plain text inside the file. */
export function pdfLock(bytes) {
  const raw = new TextDecoder('latin1').decode(bytes);
  if (/\/ByteRange\s*\[/.test(raw)) return LOCKED.signed;
  if (/\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(raw)) return LOCKED.protected;
  return '';
}

async function openPdf(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const locked = pdfLock(bytes);
  const { pdfjs, Worker, PdfAssets } = await loadPdfjs();
  const port = new Worker();
  const worker = new pdfjs.PDFWorker({ port });
  const task = pdfjs.getDocument({
    data: bytes,
    worker,
    useWorkerFetch: false,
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
  return {
    pageCount: doc.numPages,
    locked,
    async draw(canvas, pageIndex, rotate, maxW, maxH, isStale = () => false) {
      drawing?.cancel();
      const page = await doc.getPage(pageIndex + 1);
      if (isStale()) return;
      const rotation = (page.rotate + rotate) % 360;
      const base = page.getViewport({ scale: 1, rotation });
      const scale = fit(base.width, base.height, maxW, maxH);
      const off = document.createElement('canvas');
      const dpr = size(off, base.width * scale, base.height * scale);
      const job = page.render({ canvas: off, viewport: page.getViewport({ scale: scale * dpr, rotation }) });
      drawing = job;
      await job.promise;
      if (isStale()) return;
      // Drawn aside first, so the page on screen never flashes empty
      size(canvas, base.width * scale, base.height * scale);
      canvas.getContext('2d').drawImage(off, 0, 0);
    },
    close,
  };
}

export const openSource = (file) => (isPdf(file) ? openPdf(file) : openImage(file));
