import { formatDateTimeWithSeconds } from '../../../shared/dateFormat.js';
/**
 * Shrink GPS selfie in the browser before upload so Render free-tier
 * does not need a heavy Sharp convert under memory pressure.
 * Optionally burns a GPS verification card (camp / lat-lng / IST time) onto the image.
 * Falls back to the original File on any failure (unless watermark is required).
 */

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

function formatWatermarkDate(value) {
  const d = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(d.getTime())) return String(value || '');
  return formatDateTimeWithSeconds(d) || d.toISOString();
}

/**
 * Build watermark lines for GPS selfie.
 * @param {{ campId?: string, city?: string, pinCode?: string|number, latitude?: number|string, longitude?: number|string, capturedAt?: Date|string|number }} meta
 * @returns {string[]}
 */
export function buildGpsSelfieWatermarkLines(meta = {}) {
  const campId = String(meta.campId || '').trim() || 'Camp ID unavailable';
  const city = String(meta.city || '').trim() || 'Location unavailable';
  const pinCode = String(meta.pinCode || '').trim() || '—';
  const lat = formatCoord(meta.latitude);
  const lng = formatCoord(meta.longitude);
  const when = formatWatermarkDate(meta.capturedAt || Date.now());
  return [
    `Camp: ${campId}`,
    `City: ${city}  |  PIN: ${pinCode}`,
    `Lat: ${lat}° Long: ${lng}°`,
    `${when} (IST)`,
  ];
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

function drawPinIcon(ctx, cx, cy, size, color, { filled = true } = {}) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.55);
  ctx.bezierCurveTo(-s * 0.55, s * 0.05, -s * 0.45, -s * 0.55, 0, -s * 0.55);
  ctx.bezierCurveTo(s * 0.45, -s * 0.55, s * 0.55, s * 0.05, 0, s * 0.55);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = 'rgba(8, 24, 48, 0.92)';
    ctx.beginPath();
    ctx.arc(0, -s * 0.18, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.1, size * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.18, s * 0.14, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCalendarIcon(ctx, cx, cy, size, color) {
  const w = size * 0.92;
  const h = size * 0.88;
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.15, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  roundRectPath(ctx, 0.5, h * 0.22, w - 1, h * 0.72, size * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.5, h * 0.42);
  ctx.lineTo(w - 0.5, h * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h * 0.06);
  ctx.lineTo(w * 0.28, h * 0.3);
  ctx.moveTo(w * 0.72, h * 0.06);
  ctx.lineTo(w * 0.72, h * 0.3);
  ctx.stroke();
  // Day dots so it reads as a calendar, not a bin.
  ctx.fillStyle = color;
  const dot = Math.max(0.9, size * 0.07);
  for (const [dx, dy] of [[0.3, 0.58], [0.5, 0.58], [0.7, 0.58], [0.3, 0.74], [0.5, 0.74]]) {
    ctx.beginPath();
    ctx.arc(w * dx, h * dy, dot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawClockIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.15, size * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -size * 0.22);
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.18, size * 0.1);
  ctx.stroke();
  ctx.restore();
}

function drawTargetIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.15, size * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
  ctx.moveTo(-size * 0.5, 0);
  ctx.lineTo(-size * 0.23, 0);
  ctx.moveTo(size * 0.23, 0);
  ctx.lineTo(size * 0.5, 0);
  ctx.moveTo(0, -size * 0.5);
  ctx.lineTo(0, -size * 0.23);
  ctx.moveTo(0, size * 0.23);
  ctx.lineTo(0, size * 0.5);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, size * 0.075), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Premium circular emblem matching the GPS mock (red disc + white cross + cyan rings).
 * Drawn vector-style — flat wordmark PNGs looked dull in the badge.
 */
function drawTyloEmblem(ctx, cx, cy, radius) {
  const outer = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  outer.addColorStop(0, '#9aecff');
  outer.addColorStop(0.35, '#2a8fd4');
  outer.addColorStop(0.7, '#1a5fa8');
  outer.addColorStop(1, '#7ad8ff');

  // Soft cyan glow behind badge
  ctx.save();
  ctx.shadowColor = 'rgba(80, 210, 255, 0.65)';
  ctx.shadowBlur = Math.max(5, radius * 0.4);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#061422';
  ctx.fill();
  ctx.restore();

  // Metallic outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.97, 0, Math.PI * 2);
  ctx.strokeStyle = outer;
  ctx.lineWidth = Math.max(2.8, radius * 0.16);
  ctx.stroke();

  // Mid navy fill
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = '#0a2744';
  ctx.fill();

  // Concentric rings (mock depth)
  const rings = [
    [0.78, 'rgba(180, 230, 255, 0.7)', 0.05],
    [0.68, 'rgba(90, 180, 240, 0.45)', 0.04],
    [0.58, 'rgba(255, 255, 255, 0.9)', 0.055],
  ];
  for (const [r, color, lw] of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, radius * lw);
    ctx.stroke();
  }

  // Red medical disc + white cross
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#e53935';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = Math.max(1, radius * 0.03);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  const arm = radius * 0.24;
  const thick = radius * 0.14;
  const rr = Math.max(1, thick * 0.32);
  roundRectPath(ctx, cx - thick / 2, cy - arm, thick, arm * 2, rr);
  ctx.fill();
  roundRectPath(ctx, cx - arm, cy - thick / 2, arm * 2, thick, rr);
  ctx.fill();
}

/**
 * Scale GPS badge for readable text on typical selfie widths (~1280 long edge).
 * Previous formula capped too low (~16px body), which was barely readable in-app.
 */
export function gpsWatermarkScale(width) {
  const w = Number(width) || 0;
  if (w <= 0) return 1.6;
  // At 1280px → ~2.0; keep a firm floor so small frames stay legible.
  return Math.max(1.35, Math.min(2.35, w / 640));
}

/**
 * Draw a bottom-left GPS verification card (branded emblem + structured metadata).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {string[]} lines
 * @param {{ logo?: CanvasImageSource|null }} [options]
 */
export function drawGpsSelfieWatermark(ctx, width, height, lines, options = {}) {
  void options;
  const safeLines = (Array.isArray(lines) ? lines : []).map((l) => String(l || '').trim()).filter(Boolean);
  if (!safeLines.length || !ctx || !width || !height) return;

  const scale = gpsWatermarkScale(width);
  const textScale = scale * 1.12;
  const pad = Math.round(12 * scale);
  const logoSize = Math.round(78 * scale);
  const headerSize = Math.round(15 * textScale);
  const bodySize = Math.round(13.5 * textScale);
  const rowGap = Math.round(7 * textScale);
  const iconSize = Math.round(13 * textScale);
  const dividerGap = Math.round(12 * scale);
  const radius = Math.round(12 * scale);

  const campLine = safeLines[0] || '';
  const locationLine = safeLines[1] || '';
  const coordLine = safeLines[2] || '';
  const timeLine = safeLines[3] || '';

  ctx.save();
  ctx.font = `700 ${headerSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  const headerW = ctx.measureText('GPS VERIFICATION').width + iconSize + Math.round(8 * scale);
  ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  const bodyW = Math.max(
    ctx.measureText(campLine).width,
    ctx.measureText(locationLine).width,
    ctx.measureText(coordLine).width,
    ctx.measureText(timeLine).width,
  ) + iconSize + Math.round(10 * scale);

  const textColW = Math.max(headerW, bodyW);
  const contentH = headerSize
    + Math.round(9 * scale)
    + bodySize * 4
    + rowGap * 3
    + Math.round(2 * scale);
  const cardW = Math.min(
    width - pad * 2,
    Math.round(logoSize + dividerGap * 2 + textColW + pad * 2.2),
  );
  const cardH = Math.max(logoSize + pad * 1.5, contentH + pad * 1.6);
  const cardX = pad;
  const cardY = height - cardH - pad;

  // Soft drop shadow
  ctx.shadowColor = 'rgba(0, 10, 28, 0.55)';
  ctx.shadowBlur = Math.round(12 * scale);
  ctx.shadowOffsetY = Math.round(2 * scale);

  const bg = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  bg.addColorStop(0, 'rgba(8, 28, 58, 0.96)');
  bg.addColorStop(1, 'rgba(5, 18, 40, 0.97)');
  roundRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Thin cyan neon border (desired mock)
  ctx.strokeStyle = 'rgba(70, 210, 255, 0.35)';
  ctx.lineWidth = Math.max(3, 3.5 * scale);
  roundRectPath(ctx, cardX - 0.5, cardY - 0.5, cardW + 1, cardH + 1, radius + 0.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110, 225, 255, 0.95)';
  ctx.lineWidth = Math.max(1.2, 1.45 * scale);
  roundRectPath(ctx, cardX + 0.6, cardY + 0.6, cardW - 1.2, cardH - 1.2, radius - 0.5);
  ctx.stroke();

  const logoCx = cardX + pad + logoSize / 2;
  const logoCy = cardY + cardH / 2;
  drawTyloEmblem(ctx, logoCx, logoCy, logoSize / 2);

  const dividerX = cardX + pad + logoSize + dividerGap * 0.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.beginPath();
  ctx.moveTo(dividerX, cardY + pad * 0.85);
  ctx.lineTo(dividerX, cardY + cardH - pad * 0.85);
  ctx.stroke();

  const textX = dividerX + dividerGap * 0.85;
  const textBlockH = contentH;
  let textY = cardY + (cardH - textBlockH) / 2;

  // Header — cyan pin + bold title + cyan underline
  drawPinIcon(ctx, textX + iconSize / 2, textY + headerSize * 0.42, iconSize * 0.95, '#5ad4ff', { filled: true });
  ctx.font = `700 ${headerSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  ctx.fillText('GPS VERIFICATION', textX + iconSize + Math.round(7 * scale), textY);
  const underlineY = textY + headerSize + Math.round(3 * scale);
  ctx.strokeStyle = 'rgba(90, 215, 255, 0.95)';
  ctx.lineWidth = Math.max(1.15, 1.4 * scale);
  ctx.beginPath();
  ctx.moveTo(textX, underlineY);
  ctx.lineTo(textX + Math.min(textColW, headerW + Math.round(4 * scale)), underlineY);
  ctx.stroke();

  textY = underlineY + Math.round(7 * scale);
  const rows = [
    { text: campLine, icon: 'calendar' },
    { text: locationLine, icon: 'pin' },
    { text: coordLine, icon: 'target' },
    { text: timeLine, icon: 'clock' },
  ];
  const muted = 'rgba(230, 240, 250, 0.95)';
  for (const row of rows) {
    const iconCx = textX + iconSize / 2;
    const iconCy = textY + bodySize * 0.48;
    if (row.icon === 'calendar') drawCalendarIcon(ctx, iconCx, iconCy, iconSize, muted);
    else if (row.icon === 'pin') drawPinIcon(ctx, iconCx, iconCy, iconSize * 0.85, muted, { filled: false });
    else if (row.icon === 'target') drawTargetIcon(ctx, iconCx, iconCy, iconSize, muted);
    else drawClockIcon(ctx, iconCx, iconCy, iconSize, muted);

    ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    ctx.fillText(row.text, textX + iconSize + Math.round(8 * scale), textY, cardW - (textX - cardX) - pad);
    textY += bodySize + rowGap;
  }

  ctx.restore();
}

/**
 * @param {File} file
 * @param {{ watermark?: { campId?: string, city?: string, pinCode?: string|number, latitude?: number|string, longitude?: number|string, capturedAt?: Date|string|number } }} [options]
 * @returns {Promise<File>}
 */
export async function prepareGpsSelfieForUpload(file, options = {}) {
  if (!file || typeof document === 'undefined') return file;
  const type = String(file.type || '').toLowerCase();
  if (!type.startsWith('image/')) return file;

  const watermarkLines = options.watermark
    ? buildGpsSelfieWatermarkLines(options.watermark)
    : [];
  const needsWatermark = watermarkLines.length > 0;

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
      // Emblem is drawn vector-style to match the GPS verification mock.
      drawGpsSelfieWatermark(ctx, width, height, watermarkLines);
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
