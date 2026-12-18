/**
 * Fonts and scan decoders the PDF reader needs for some files (scanned copies often use them).
 * Served from our own site, and each is downloaded only when a PDF asks for it.
 */
const FILES = import.meta.glob(
  [
    '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm',
    '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
    '/node_modules/pdfjs-dist/cmaps/*.bcmap',
  ],
  { query: '?url&no-inline', import: 'default', eager: true },
);
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [path.split('/').pop(), url]));

export class PdfAssets {
  async fetch({ filename }) {
    const url = URLS.get(filename);
    if (!url) throw new Error(`Unknown PDF asset ${filename}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load PDF asset ${filename}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}
