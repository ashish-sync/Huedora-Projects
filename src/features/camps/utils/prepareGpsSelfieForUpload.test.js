import { describe, expect, it, vi } from 'vitest';
import {
  buildGpsSelfieWatermarkLines,
  buildGpsSelfieWatermarkRows,
  gpsSelfieFileName,
  gpsWatermarkLayout,
  imageExtensionForMime,
} from './prepareGpsSelfieForUpload.js';

describe('gpsWatermarkLayout', () => {
  it('spans the full photo width along the bottom, with a small inset', () => {
    const { cardX, cardY, cardW, cardH, margin } = gpsWatermarkLayout(960, 1280);
    expect(cardX).toBe(margin);
    expect(cardW).toBe(960 - margin * 2);
    expect(margin).toBeLessThanOrEqual(12);
    expect(cardY + cardH + margin).toBe(1280);
    // Keeps the mock's proportions on a portrait selfie.
    expect(cardW / cardH).toBeCloseTo(1495 / 445, 1);
  });

  it('never covers more than 30% of a short landscape photo', () => {
    const { cardW, cardH } = gpsWatermarkLayout(1280, 720);
    expect(cardW).toBeGreaterThan(1240);
    expect(cardH / 720).toBeLessThanOrEqual(0.3 + 1e-9);
  });
});

describe('buildGpsSelfieWatermarkLines', () => {
  it('includes camp id, city and PIN, lat/lng, and a 12-hour IST time line', () => {
    const lines = buildGpsSelfieWatermarkLines({
      campId: '26-12-0942',
      city: 'Lucknow',
      pincode: 226010,
      latitude: 26.864863,
      longitude: 80.915678,
      capturedAt: new Date('2026-12-12T08:37:04+05:30'),
    });
    expect(lines).toEqual([
      'Camp: 26-12-0942',
      'City: Lucknow   |   PIN: 226010',
      'Lat: 26.864863°   Long: 80.915678°',
      '12-12-2026 08:37:04 AM (IST)',
    ]);
  });

  it('shows afternoon times as PM in India time, whatever the device time zone', () => {
    const lines = buildGpsSelfieWatermarkLines({ capturedAt: new Date('2026-12-12T09:05:00Z') });
    expect(lines[3]).toBe('12-12-2026 02:35:00 PM (IST)');
  });

  it('marks values bold and labels regular, as in the mock', () => {
    const rows = buildGpsSelfieWatermarkRows({ campId: '26-12-0942', city: 'Lucknow', pincode: '226010' });
    expect(rows.map((r) => r.icon)).toEqual(['calendar', 'pin', 'target', 'clock']);
    expect(rows[0].segments).toEqual([{ text: 'Camp: ' }, { text: '26-12-0942', bold: true }]);
    expect(rows[1].segments.filter((s) => s.bold).map((s) => s.text)).toEqual(['Lucknow', '226010']);
  });

  it('names the upload from the actual image MIME, never a lying .jpg', () => {
    expect(imageExtensionForMime('image/jpeg')).toBe('.jpg');
    expect(imageExtensionForMime('image/png')).toBe('.png');
    expect(imageExtensionForMime('image/webp')).toBe('.webp');
    expect(gpsSelfieFileName('gps-selfie.jpg', 'image/png')).toBe('gps-selfie.png');
    expect(gpsSelfieFileName('snap.webp', 'image/jpeg')).toBe('snap.jpg');
  });

  it('falls back when camp id, city, PIN or coords are missing', () => {
    const lines = buildGpsSelfieWatermarkLines({});
    expect(lines[0]).toBe('Camp: Camp ID unavailable');
    expect(lines[1]).toBe('City: —   |   PIN: —');
    expect(lines[2]).toBe('Lat: —   Long: —');
    expect(lines[3]).toMatch(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2} (AM|PM) \(IST\)$/);
  });
});

describe('loadGpsCardLogo', () => {
  it('resolves null instead of failing when the logo cannot load, so uploads never wait on it', async () => {
    vi.resetModules();
    const RealImage = globalThis.Image;
    const created = [];
    globalThis.Image = class {
      constructor() { created.push(this); }
      set src(value) { this._src = value; setTimeout(() => this.onerror?.(), 0); }
      get src() { return this._src; }
    };
    try {
      const { loadGpsCardLogo } = await import('./prepareGpsSelfieForUpload.js');
      await expect(loadGpsCardLogo()).resolves.toBeNull();
      expect(created[0].src).toBe('/brand/tylo-emblem-256.png');
      // A failure is not cached: the next selfie tries again.
      await loadGpsCardLogo();
      expect(created).toHaveLength(2);
    } finally {
      globalThis.Image = RealImage;
    }
  });

  it('loads the transparent brand emblem once and reuses it', async () => {
    vi.resetModules();
    const RealImage = globalThis.Image;
    const created = [];
    globalThis.Image = class {
      constructor() { created.push(this); this.naturalWidth = 0; }
      set src(value) { this._src = value; setTimeout(() => { this.naturalWidth = 512; this.onload?.(); }, 0); }
      get src() { return this._src; }
    };
    try {
      const { loadGpsCardLogo } = await import('./prepareGpsSelfieForUpload.js');
      const first = await loadGpsCardLogo();
      const second = await loadGpsCardLogo();
      expect(first).toBe(second);
      expect(first.naturalWidth).toBe(512);
      expect(created).toHaveLength(1);
    } finally {
      globalThis.Image = RealImage;
    }
  });
});
