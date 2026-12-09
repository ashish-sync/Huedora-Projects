import { describe, expect, it } from 'vitest';
import {
  buildGpsSelfieWatermarkLines,
  gpsSelfieFileName,
  gpsWatermarkScale,
  imageExtensionForMime,
} from './prepareGpsSelfieForUpload.js';

describe('gpsWatermarkScale', () => {
  it('keeps a readable floor and enlarges on typical 1280 selfie edge', () => {
    expect(gpsWatermarkScale(640)).toBeGreaterThanOrEqual(1.35);
    expect(gpsWatermarkScale(1280)).toBeGreaterThanOrEqual(1.9);
    expect(gpsWatermarkScale(1280)).toBeLessThanOrEqual(2.35);
    expect(gpsWatermarkScale(2000)).toBe(2.35);
  });
});

describe('buildGpsSelfieWatermarkLines', () => {
  it('includes camp id, lat/lng, and a date line', () => {
    const lines = buildGpsSelfieWatermarkLines({
      campId: '26-08-0028',
      latitude: 19.07609,
      longitude: 72.877655,
      capturedAt: new Date('2026-10-05T03:30:12'),
    });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Camp: 26-08-0028');
    expect(lines[1]).toContain('Lat: 19.076090°');
    expect(lines[1]).toContain('Long: 72.877655°');
    expect(lines[2]).toMatch(/2026/);
    expect(lines[2]).toContain('(IST)');
  });

  it('names the upload from the actual image MIME, never a lying .jpg', () => {
    expect(imageExtensionForMime('image/jpeg')).toBe('.jpg');
    expect(imageExtensionForMime('image/png')).toBe('.png');
    expect(imageExtensionForMime('image/webp')).toBe('.webp');
    expect(gpsSelfieFileName('gps-selfie.jpg', 'image/png')).toBe('gps-selfie.png');
    expect(gpsSelfieFileName('snap.webp', 'image/jpeg')).toBe('snap.jpg');
  });

  it('falls back when camp id or coords are missing', () => {
    const lines = buildGpsSelfieWatermarkLines({});
    expect(lines[0]).toBe('Camp: Camp ID unavailable');
    expect(lines[1]).toBe('Lat: —° Long: —°');
    expect(lines[2]).toBeTruthy();
  });
});
