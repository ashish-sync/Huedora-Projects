/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { AGREEMENT_STATUS_META, agreementStatusLabel } from './agreementsMeta.js';

describe('agreementsMeta (W4 AGR-01)', () => {
  it('unifies SENT label to Pending signature (list+detail)', () => {
    expect(AGREEMENT_STATUS_META.SENT.label).toBe('Pending signature');
    expect(AGREEMENT_STATUS_META.PARTIALLY_SIGNED.label).toBe('Partially signed');
    expect(agreementStatusLabel('SENT')).toBe('Pending signature');
  });
});
