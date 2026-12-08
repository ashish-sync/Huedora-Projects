import { describe, expect, it } from 'vitest';
import {
  AUTO_CERTIFICATE_PREVIEW_VALUE,
  applySystemPlaceholderDefaults,
  defaultsToTodayPlaceholder,
  isAutoCertificateIdPlaceholder,
  isDatePlaceholder,
  isTodayDatePlaceholder,
} from './datePlaceholderFields.js';

describe('datePlaceholderFields', () => {
  it('detects Todays Date and Effective Date labels', () => {
    expect(isDatePlaceholder({ label: 'Todays Date', type: 'text' })).toBe(true);
    expect(isDatePlaceholder({ label: "Today's Date", type: 'text' })).toBe(true);
    expect(isDatePlaceholder({ label: 'Effective Date', key: 'effective_date' })).toBe(true);
    expect(isDatePlaceholder({ type: 'date', label: 'Anything' })).toBe(true);
    expect(isDatePlaceholder({ key: 'Today', label: 'Today' })).toBe(true);
  });

  it('does not treat Remarks as a date', () => {
    expect(isDatePlaceholder({ label: 'Remarks', type: 'text' })).toBe(false);
    expect(isDatePlaceholder({ label: 'Update', type: 'text' })).toBe(false);
  });

  it('identifies today date fields for defaulting', () => {
    expect(isTodayDatePlaceholder({ label: 'Todays Date' })).toBe(true);
    expect(isTodayDatePlaceholder({ label: 'Today' })).toBe(true);
    expect(isTodayDatePlaceholder({ key: 'Today', label: 'Today' })).toBe(true);
    expect(isTodayDatePlaceholder({ label: 'Issue Date' })).toBe(true);
    expect(isTodayDatePlaceholder({ label: 'Effective Date' })).toBe(false);
    expect(defaultsToTodayPlaceholder({ label: 'Todays Date' })).toBe(true);
    expect(defaultsToTodayPlaceholder({ label: 'Effective Date' })).toBe(true);
    expect(defaultsToTodayPlaceholder({ label: 'End Date' })).toBe(false);
  });

  it('detects auto certificate id tokens', () => {
    expect(isAutoCertificateIdPlaceholder({ label: 'Auto' })).toBe(true);
    expect(isAutoCertificateIdPlaceholder({ key: 'Auto', label: 'Auto' })).toBe(true);
    expect(isAutoCertificateIdPlaceholder({ label: 'Certificate ID Auto' })).toBe(true);
    expect(isAutoCertificateIdPlaceholder({ label: 'Name Here' })).toBe(false);
  });

  it('fills blank Auto / Today system fields for fill-preview', () => {
    const next = applySystemPlaceholderDefaults(
      [
        { key: 'Name Here', label: 'Name Here' },
        { key: 'Auto', label: 'Auto' },
        { key: 'Today', label: 'Today' },
      ],
      { 'Name Here': 'Priya Sharma' },
      { today: '2026-12-08' },
    );
    expect(next['Name Here']).toBe('Priya Sharma');
    expect(next.Auto).toBe(AUTO_CERTIFICATE_PREVIEW_VALUE);
    expect(next.Today).toBe('2026-12-08');
  });
});
