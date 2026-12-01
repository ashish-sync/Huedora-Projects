/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildLocalCommercialMetaFallback,
  paymentStatusFromAgeingDaysWithMeta,
  COMMERCIAL_AGEING_POLICY,
} from './commercialMeta.js';
import { COMMERCIAL_STATUS_BY_TYPE, paymentStatusFromAgeingDays } from './commercialPaymentStatus.js';

describe('commercialMeta (W2 FIN-02)', () => {
  it('local fallback matches Client COMMERCIAL_STATUS_BY_TYPE', () => {
    const meta = buildLocalCommercialMetaFallback();
    expect(meta.commercialStatusByType).toEqual(COMMERCIAL_STATUS_BY_TYPE);
    expect(meta.ageing.unpaidUnderMaxDays).toBe(30);
  });

  it('ageing helper stays parity with commercialPaymentStatus', () => {
    expect(paymentStatusFromAgeingDaysWithMeta(30)).toBe(paymentStatusFromAgeingDays(30));
    expect(paymentStatusFromAgeingDaysWithMeta(31)).toBe(paymentStatusFromAgeingDays(31));
    expect(paymentStatusFromAgeingDaysWithMeta(31, {
      ageing: { unpaidUnderMaxDays: 30, underLabel: COMMERCIAL_AGEING_POLICY.underLabel, overLabel: COMMERCIAL_AGEING_POLICY.overLabel },
    })).toBe('Unpaid over 30D');
  });
});
