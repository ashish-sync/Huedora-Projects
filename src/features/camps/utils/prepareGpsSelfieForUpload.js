/**
 * Shrink GPS selfie in the browser before upload so Render free-tier
 * does not need a heavy Sharp convert under memory pressure.
 * Optionally burns a full-width GPS verification card (camp / city + PIN / lat-lng / IST time) onto the image.
 * Falls back to the original File on any failure (unless watermark is required).
 */

import { BRAND_LOGO_SRC } from '../../../shared/brandAssets.js';

const GPS_LONG_EDGE = 1280;
const GPS_JPEG_QUALITY = 0.82;

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image for resize'));
    };
    img.src = url;
  });
}

const LOGO_LOAD_TIMEOUT_MS = 4000;
let brandLogoPromise = null;

/**
 * The Tylo emblem (transparent PNG) for the GPS card, loaded once and cached.
 * Resolves null if it cannot load in time, so a selfie upload never waits on it.
 * @returns {Promise<HTMLImageElement|null>}
 */
export function loadGpsCardLogo() {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!brandLogoPromise) {
    brandLogoPromise = new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(null), LOGO_LOAD_TIMEOUT_MS);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img.naturalWidth > 0 ? img : null);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = BRAND_LOGO_SRC;
    }).then((img) => {
      if (!img) brandLogoPromise = null; // retry on the next selfie
      return img;
    });
  }
  return brandLogoPromise;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

export function imageExtensionForMime(type) {
  const t = String(type || '').toLowerCase();
  if (t.includes('webp')) return '.webp';
  if (t.includes('png')) return '.png';
  if (t.includes('gif')) return '.gif';
  return '.jpg';
}

export function gpsSelfieFileName(baseName, mimeType) {
  const base = String(baseName || 'gps-selfie').replace(/\.[^.]+$/, '');
  return `${base}${imageExtensionForMime(mimeType)}`;
}

async function blobHasJpegMagic(blob) {
  if (!blob || blob.size < 3) return false;
  try {
    const buf = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  } catch {
    return false;
  }
}

function mimeLooksLikeJpeg(type) {
  const t = String(type || '').toLowerCase();
  return t === 'image/jpeg' || t === 'image/jpg';
}

/**
 * Encode canvas as a real JPEG. Some browsers ignore toBlob('image/jpeg') and
 * return PNG/WebP bytes — naming those `.jpg` trips "JPEG signature mismatch".
 */
export async function encodeCanvasAsJpegBlob(canvas) {
  const fromToBlob = await canvasToBlob(canvas, 'image/jpeg', GPS_JPEG_QUALITY);
  if (fromToBlob && fromToBlob.size > 0 && await blobHasJpegMagic(fromToBlob)) {
    return mimeLooksLikeJpeg(fromToBlob.type)
      ? fromToBlob
      : new Blob([fromToBlob], { type: 'image/jpeg' });
  }

  try {
    const dataUrl = canvas.toDataURL('image/jpeg', GPS_JPEG_QUALITY);
    if (dataUrl.startsWith('data:image/jpeg')) {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      if (blob && blob.size > 0 && await blobHasJpegMagic(blob)) {
        return mimeLooksLikeJpeg(blob.type)
          ? blob
          : new Blob([blob], { type: 'image/jpeg' });
      }
    }
  } catch {
    /* fall through */
  }

  if (fromToBlob && fromToBlob.size > 0) return fromToBlob;
  return canvasToBlob(canvas, 'image/png');
}

function formatCoord(value, digits = 6) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

/** `12 Dec 2026, 08:37:04 AM` in India time, whatever the device's own time zone. */
function formatWatermarkDate(value) {
  const d = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(d.getTime())) return String(value || '');
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).formatToParts(d);
    const p = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const period = String(p.dayPeriod || '').toUpperCase();
    return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}:${p.second} ${period}`.trim();
  } catch {
    return d.toISOString();
  }
}

function cleanText(value) {
  return String(value ?? '').trim();
}

/**
 * Watermark rows as styled segments: labels regular, values bold (matches the GPS card mock).
 * @param {{ campId?: string, city?: string, pincode?: string|number, latitude?: number|string, longitude?: number|string, capturedAt?: Date|string|number }} meta
 * @returns {{ icon: 'calendar'|'pin'|'target'|'clock', segments: { text: string, bold?: boolean }[] }[]}
 */
export function buildGpsSelfieWatermarkRows(meta = {}) {
  const campId = cleanText(meta.campId) || 'Camp ID unavailable';
  const city = cleanText(meta.city) || '—';
  const pincode = cleanText(meta.pincode) || '—';
  const lat = formatCoord(meta.latitude);
  const lng = formatCoord(meta.longitude);
  const degree = (v) => (v === '—' ? v : `${v}°`);
  return [
    { icon: 'calendar', segments: [{ text: 'Camp: ' }, { text: campId, bold: true }] },
    {
      icon: 'pin',
      segments: [
        { text: 'City: ' },
        { text: city, bold: true },
        { text: '   |   ' },
        { text: 'PIN: ' },
        { text: pincode, bold: true },
      ],
    },
    {
      icon: 'target',
      segments: [
        { text: 'Lat: ' },
        { text: degree(lat), bold: true },
        { text: '   Long: ' },
        { text: degree(lng), bold: true },
      ],
    },
    { icon: 'clock', segments: [{ text: `${formatWatermarkDate(meta.capturedAt || Date.now())} (IST)` }] },
  ];
}

/**
 * Plain-text form of the watermark rows (one string per row).
 * @param {Parameters<typeof buildGpsSelfieWatermarkRows>[0]} meta
 * @returns {string[]}
 */
export function buildGpsSelfieWatermarkLines(meta = {}) {
  return buildGpsSelfieWatermarkRows(meta).map((row) => row.segments.map((s) => s.text).join(''));
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

const CYAN = '#29c5f6';
const ICON_COLOR = '#ffffff';

function pinPath(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.bezierCurveTo(-s * 0.18, s * 0.26, -s * 0.38, s * 0.02, -s * 0.38, -s * 0.14);
  ctx.arc(0, -s * 0.14, s * 0.38, Math.PI, 0);
  ctx.bezierCurveTo(s * 0.38, s * 0.02, s * 0.18, s * 0.26, 0, s * 0.5);
  ctx.closePath();
}

function drawPinIcon(ctx, cx, cy, size, color, { filled = true } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  pinPath(ctx, size);
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#0a1626';
    ctx.beginPath();
    ctx.arc(0, -size * 0.14, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.2, size * 0.09);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -size * 0.14, size * 0.13, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCalendarIcon(ctx, cx, cy, size, color) {
  const w = size * 0.9;
  const h = size * 0.86;
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  roundRectPath(ctx, 0, h * 0.14, w, h * 0.86, size * 0.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, h * 0.38);
  ctx.lineTo(w, h * 0.38);
  ctx.moveTo(w * 0.27, 0);
  ctx.lineTo(w * 0.27, h * 0.26);
  ctx.moveTo(w * 0.73, 0);
  ctx.lineTo(w * 0.73, h * 0.26);
  ctx.stroke();
  const cell = size * 0.11;
  for (const [dx, dy] of [[0.22, 0.56], [0.44, 0.56], [0.66, 0.56], [0.22, 0.76], [0.44, 0.76], [0.66, 0.76]]) {
    ctx.fillRect(w * dx, h * dy, cell, cell * 0.8);
  }
  ctx.restore();
}

function drawTargetIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  const inner = size * 0.32;
  const outer = size * 0.5;
  ctx.beginPath();
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    ctx.moveTo(dx * inner, dy * inner);
    ctx.lineTo(dx * outer, dy * outer);
  }
  ctx.stroke();
  ctx.restore();
}

function drawClockIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.26);
  ctx.lineTo(0, 0);
  ctx.lineTo(size * 0.2, size * 0.16);
  ctx.stroke();
  ctx.restore();
}

/**
 * Drawn stand-in for the Tylo emblem, used only when the logo image cannot load:
 * blue gradient ring, inner ring opened by a chevron, red medical cross.
 */
function drawTyloEmblem(ctx, cx, cy, radius) {
  ctx.save();
  const ring = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  ring.addColorStop(0, '#1636a8');
  ring.addColorStop(0.55, '#1a73d9');
  ring.addColorStop(1, '#2fc3f2');
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.8, 0, Math.PI * 2);
  ctx.strokeStyle = ring;
  ctx.lineWidth = radius * 0.2;
  ctx.stroke();

  // Inner ring, opened at the top by the chevron.
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.5, -Math.PI * 0.2, Math.PI * 1.2);
  ctx.strokeStyle = ring;
  ctx.lineWidth = radius * 0.1;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.44, cy - radius * 0.3);
  ctx.lineTo(cx, cy - radius * 0.06);
  ctx.lineTo(cx + radius * 0.44, cy - radius * 0.3);
  ctx.strokeStyle = '#1a5cc8';
  ctx.lineWidth = radius * 0.07;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.fillStyle = '#e02424';
  const arm = radius * 0.3;
  const thick = radius * 0.17;
  const ccy = cy + radius * 0.06;
  ctx.fillRect(cx - thick / 2, ccy - arm, thick, arm * 2);
  ctx.fillRect(cx - arm, ccy - thick / 2, arm * 2, thick);
  ctx.restore();
}

/** Card geometry in design units, taken from the GPS card mock (card ≈ 1495 × 445). */
const CARD = {
  width: 1495,
  height: 445,
  contentWidth: 1400,
  radius: 56,
  border: 9,
  emblem: { cx: 185, cy: 222, r: 140 },
  divider: { x: 363, top: 45, bottom: 400, width: 4 },
  header: { iconCx: 455, iconCy: 64, iconSize: 72, textX: 508, top: 34, size: 62 },
  underline: { y: 112, x1: 508, x2: 1222, width: 4 },
  rows: { iconCx: 455, iconSize: 46, textX: 528, size: 45, centers: [158, 226, 297, 368] },
};

/** Never let the card cover more than this share of the photo's height. */
const MAX_CARD_HEIGHT_SHARE = 0.3;

/**
 * Where the GPS card sits: full photo width along the bottom, with a small inset,
 * scaled down only when it would cover too much of a short (landscape) photo.
 * @param {number} width
 * @param {number} height
 */
export function gpsWatermarkLayout(width, height) {
  const w = Math.max(1, Number(width) || 0);
  const h = Math.max(1, Number(height) || 0);
  const margin = Math.max(2, Math.round(w * 0.012));
  const cardW = w - margin * 2;
  const unit = Math.min(cardW / CARD.width, (h * MAX_CARD_HEIGHT_SHARE) / CARD.height);
  const cardH = Math.round(CARD.height * unit);
  return { unit, margin, cardX: margin, cardY: h - cardH - margin, cardW, cardH };
}

const FONT_FAMILY = '"Plus Jakarta Sans", Inter, "Segoe UI", system-ui, sans-serif';

function drawSegments(ctx, segments, x, centerY, size, maxWidth) {
  const fontFor = (bold, px) => `${bold ? 700 : 500} ${px}px ${FONT_FAMILY}`;
  const widthAt = (px) => segments.reduce((sum, s) => {
    ctx.font = fontFor(s.bold, px);
    return sum + ctx.measureText(s.text).width;
  }, 0);
  let px = size;
  const natural = widthAt(px);
  if (natural > maxWidth && natural > 0) px = Math.max(1, Math.floor(size * (maxWidth / natural)));
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  let cursor = x;
  for (const s of segments) {
    ctx.font = fontFor(s.bold, px);
    ctx.fillText(s.text, cursor, centerY);
    cursor += ctx.measureText(s.text).width;
  }
}

/**
 * Draw the GPS verification card across the bottom of the photo.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {ReturnType<typeof buildGpsSelfieWatermarkRows>|string[]} rows segment rows, or plain lines
 * @param {{ logo?: CanvasImageSource|null }} [options] logo: the Tylo emblem; a drawn stand-in is used without it
 */
export function drawGpsSelfieWatermark(ctx, width, height, rows, options = {}) {
  const safeRows = (Array.isArray(rows) ? rows : [])
    .map((row, i) => (typeof row === 'string'
      ? { icon: ['calendar', 'pin', 'target', 'clock'][i] || 'clock', segments: [{ text: row.trim() }] }
      : row))
    .filter((row) => row?.segments?.some((s) => cleanText(s.text)))
    .slice(0, CARD.rows.centers.length);
  if (!safeRows.length || !ctx || !width || !height) return;

  const { unit: u, cardX, cardY, cardW, cardH } = gpsWatermarkLayout(width, height);
  const X = (v) => cardX + v * u;
  const Y = (v) => cardY + v * u;

  ctx.save();

  // Card body with a soft shadow, then the cyan border.
  ctx.shadowColor = 'rgba(0, 8, 20, 0.6)';
  ctx.shadowBlur = Math.round(24 * u);
  const bg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  bg.addColorStop(0, 'rgba(12, 27, 48, 0.97)');
  bg.addColorStop(1, 'rgba(7, 17, 33, 0.97)');
  roundRectPath(ctx, cardX, cardY, cardW, cardH, CARD.radius * u);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  const half = (CARD.border * u) / 2;
  ctx.shadowColor = 'rgba(41, 197, 246, 0.55)';
  ctx.shadowBlur = Math.round(14 * u);
  roundRectPath(ctx, cardX + half, cardY + half, cardW - half * 2, cardH - half * 2, CARD.radius * u - half);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = Math.max(1.5, CARD.border * u);
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  const emblemSize = CARD.emblem.r * 2 * u;
  if (options.logo) {
    // Real brand emblem, transparent around and inside the rings.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      options.logo,
      X(CARD.emblem.cx) - emblemSize / 2,
      Y(CARD.emblem.cy) - emblemSize / 2,
      emblemSize,
      emblemSize,
    );
  } else {
    drawTyloEmblem(ctx, X(CARD.emblem.cx), Y(CARD.emblem.cy), CARD.emblem.r * u);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1, CARD.divider.width * u);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(X(CARD.divider.x), Y(CARD.divider.top));
  ctx.lineTo(X(CARD.divider.x), Y(CARD.divider.bottom));
  ctx.stroke();

  // Header: cyan pin, bold title, cyan underline.
  const hd = CARD.header;
  drawPinIcon(ctx, X(hd.iconCx), Y(hd.iconCy), hd.iconSize * u, CYAN, { filled: true });
  ctx.font = `800 ${Math.round(hd.size * u)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  ctx.fillText('GPS VERIFICATION', X(hd.textX), Y(hd.top), (CARD.underline.x2 - hd.textX + 40) * u);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = Math.max(1, CARD.underline.width * u);
  ctx.beginPath();
  ctx.moveTo(X(CARD.underline.x1), Y(CARD.underline.y));
  ctx.lineTo(X(CARD.underline.x2), Y(CARD.underline.y));
  ctx.stroke();

  const rs = CARD.rows;
  const iconSize = rs.iconSize * u;
  const textMax = cardX + cardW - X(rs.textX) - 28 * u;
  safeRows.forEach((row, i) => {
    const cy = Y(rs.centers[i]);
    const icx = X(rs.iconCx);
    if (row.icon === 'calendar') drawCalendarIcon(ctx, icx, cy, iconSize, ICON_COLOR);
    else if (row.icon === 'pin') drawPinIcon(ctx, icx, cy, iconSize, ICON_COLOR, { filled: false });
    else if (row.icon === 'target') drawTargetIcon(ctx, icx, cy, iconSize, ICON_COLOR);
    else drawClockIcon(ctx, icx, cy, iconSize, ICON_COLOR);
    drawSegments(ctx, row.segments, X(rs.textX), cy, Math.round(rs.size * u), textMax);
  });

  ctx.restore();
}

/**
 * @param {File} file
 * @param {{ watermark?: { campId?: string, city?: string, pincode?: string|number, latitude?: number|string, longitude?: number|string, capturedAt?: Date|string|number } }} [options]
 * @returns {Promise<File>}
 */
export async function prepareGpsSelfieForUpload(file, options = {}) {
  if (!file || typeof document === 'undefined') return file;
  const type = String(file.type || '').toLowerCase();
  if (!type.startsWith('image/')) return file;

  const watermarkRows = options.watermark
    ? buildGpsSelfieWatermarkRows(options.watermark)
    : [];
  const needsWatermark = watermarkRows.length > 0;

  // Already-small WebP with no watermark: leave as-is (server passthrough).
  if (!needsWatermark && type === 'image/webp' && file.size <= 800 * 1024) return file;

  try {
    const img = await loadImageElement(file);
    const maxDim = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const scale = maxDim > GPS_LONG_EDGE ? GPS_LONG_EDGE / maxDim : 1;
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    if (needsWatermark) {
      // Full-width GPS verification card along the bottom of the photo.
      drawGpsSelfieWatermark(ctx, width, height, watermarkRows, { logo: await loadGpsCardLogo() });
    }

    const blob = await encodeCanvasAsJpegBlob(canvas);
    if (!blob || blob.size <= 0) return file;

    // Without watermark, keep original if compression did not help.
    if (!needsWatermark && blob.size >= file.size && maxDim <= GPS_LONG_EDGE) return file;

    const mime = String(blob.type || '').toLowerCase().startsWith('image/')
      ? blob.type
      : 'image/jpeg';
    return new File([blob], gpsSelfieFileName(file.name || 'gps-selfie', mime), {
      type: mime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
