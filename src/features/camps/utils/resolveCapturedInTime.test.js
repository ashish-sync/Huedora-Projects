import { describe, expect, it } from 'vitest';
import { resolveCapturedInTime } from './resolveCapturedInTime.js';

describe('resolveCapturedInTime', () => {
  it('floors early GPS capture to camp start', () => {
    expect(resolveCapturedInTime('08:15', '09:00', '2026-12-01')).toBe('09:00');
    expect(resolveCapturedInTime('8:15 AM', '09:00', { campDate: '2026-11-30' })).toBe('09:00');
  });

  it('keeps late GPS capture as the actual clock', () => {
    expect(resolveCapturedInTime('09:15', '09:00', '2026-12-01')).toBe('09:15');
    expect(resolveCapturedInTime('9:15 AM', '09:00', '2026-12-01')).toBe('09:15');
  });

  it('keeps on-time capture as camp start', () => {
    expect(resolveCapturedInTime('09:00', '09:00', '2026-12-01')).toBe('09:00');
  });

  it('returns the actual clock when camp start is missing', () => {
    expect(resolveCapturedInTime('08:15', '', '2026-12-01')).toBe('08:15');
  });

  it('returns empty for invalid capture clocks', () => {
    expect(resolveCapturedInTime('', '09:00', '2026-12-01')).toBe('');
    expect(resolveCapturedInTime('not-a-time', '09:00', '2026-12-01')).toBe('');
  });
});
