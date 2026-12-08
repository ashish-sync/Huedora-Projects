import { describe, expect, it } from 'vitest';
import {
  campDurationConfirmMessage,
  pastePreviewDurationConfirmMessage,
} from './campDurationWarning.js';

describe('camp duration confirm copy', () => {
  it('asks before saving a duration outside 02:00–08:00', () => {
    expect(campDurationConfirmMessage(1)).toMatch(/Continue\?/);
    expect(campDurationConfirmMessage(4)).toBe('');
  });

  it('asks before creating paste rows with an out-of-range duration', () => {
    const message = pastePreviewDurationConfirmMessage([
      { valid: true, row: { durationHours: 10 } },
      { valid: true, duplicateOf: 'x', row: { durationHours: 1 } },
    ]);
    expect(message).toMatch(/10:00|10/);
    expect(message).toMatch(/Continue creating camp/);
  });
});
