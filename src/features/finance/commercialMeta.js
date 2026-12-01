/**
 * Client consumer for GET /finance/commercial-meta (W2 FIN-02).
 */

import { api } from '../../shared/api.js';
import { COMMERCIAL_STATUS_BY_TYPE, COMMERCIAL_STAGE_FILTERS } from './commercialPaymentStatus.js';

let cached = null;

export const COMMERCIAL_AGEING_POLICY = Object.freeze({
  unpaidUnderMaxDays: 30,
  underLabel: 'Unpaid under 30D',
  overLabel: 'Unpaid over 30D',
});

export function buildLocalCommercialMetaFallback() {
  return {
    version: 'finance-commercial-meta-local-fallback',
    commercialStatusByType: COMMERCIAL_STATUS_BY_TYPE,
    commercialStageFilters: COMMERCIAL_STAGE_FILTERS,
    ageing: COMMERCIAL_AGEING_POLICY,
  };
}

export async function fetchCommercialMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/finance/commercial-meta');
    const data = res?.data || res;
    if (data?.commercialStatusByType || data?.commercialStatuses) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalCommercialMetaFallback();
  return cached;
}

export function clearCommercialMetaCache() {
  cached = null;
}

/** Prefer meta ageing policy when present. */
export function paymentStatusFromAgeingDaysWithMeta(days, meta = null) {
  const max = meta?.ageing?.unpaidUnderMaxDays ?? COMMERCIAL_AGEING_POLICY.unpaidUnderMaxDays;
  const under = meta?.ageing?.underLabel ?? COMMERCIAL_AGEING_POLICY.underLabel;
  const over = meta?.ageing?.overLabel ?? COMMERCIAL_AGEING_POLICY.overLabel;
  if (days == null || !Number.isFinite(days) || days < 0) return under;
  if (days <= max) return under;
  return over;
}
