import { describe, expect, it } from 'vitest';
import {
  QIE_DISPLAY,
  QIE_TICK_LEGEND,
  qieIndicatorClass,
  qieIndicatorGlyph,
  qieIndicatorLabel,
  resolveQieDisplay,
} from './qieIndicators.js';

describe('resolveQieDisplay Contact Directory ticks', () => {
  it('hides the indicator when nothing is submitted', () => {
    expect(resolveQieDisplay({})).toBe(QIE_DISPLAY.NONE);
    expect(resolveQieDisplay({ url: '', summary: null })).toBe(QIE_DISPLAY.NONE);
  });

  it('shows Under Review as red-circle state while QIE is in progress', () => {
    expect(resolveQieDisplay({
      url: '/uploads/cert.pdf',
      summary: { indicator: 'amber', status: 'hr_review', verificationId: 'q1' },
    })).toBe(QIE_DISPLAY.REVIEW);
    expect(qieIndicatorGlyph(QIE_DISPLAY.REVIEW)).toBe('●');
    expect(qieIndicatorClass(QIE_DISPLAY.REVIEW)).toBe('review');
    expect(qieIndicatorLabel(QIE_DISPLAY.REVIEW)).toBe('Under Review');
  });

  it('shows single tick when Verified', () => {
    expect(resolveQieDisplay({
      url: '/uploads/cert.pdf',
      summary: { indicator: 'green', status: 'verified', verificationId: 'q1' },
    })).toBe(QIE_DISPLAY.VERIFIED);
    expect(qieIndicatorGlyph(QIE_DISPLAY.VERIFIED)).toBe('✓');
    expect(qieIndicatorLabel(QIE_DISPLAY.VERIFIED)).toBe('Single tick – Verified');
  });

  it('shows double tick when TYLO Certified even without QIE green', () => {
    expect(resolveQieDisplay({
      url: '',
      summary: null,
      tyloCertified: true,
    })).toBe(QIE_DISPLAY.CERTIFIED);
    expect(qieIndicatorGlyph(QIE_DISPLAY.CERTIFIED)).toBe('✓✓');
    expect(qieIndicatorLabel(QIE_DISPLAY.CERTIFIED)).toBe('Double tick – TYLO Certified');
  });

  it('keeps unsuccessful verification as a distinct failed state', () => {
    expect(resolveQieDisplay({
      url: '/uploads/cert.pdf',
      summary: { indicator: 'red', status: 'rejected', verificationId: 'q1' },
    })).toBe(QIE_DISPLAY.FAILED);
    expect(qieIndicatorGlyph(QIE_DISPLAY.FAILED)).toBe('✕');
  });

  it('exposes legend copy for Verified and TYLO Certified', () => {
    expect(QIE_TICK_LEGEND).toHaveLength(2);
    expect(QIE_TICK_LEGEND[0].title).toMatch(/Single tick/);
    expect(QIE_TICK_LEGEND[1].title).toMatch(/Double tick/);
    expect(QIE_TICK_LEGEND[1].description).toMatch(/Document One/i);
  });
});
