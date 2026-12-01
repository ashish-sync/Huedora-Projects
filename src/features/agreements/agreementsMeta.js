/**
 * Client consumer for GET /agreements/meta (W4 AGR-01 / AGR-07 / SIG-01).
 * Unified status labels — resolves prior list≠detail drift.
 */

import { api } from '../../shared/api.js';
import { DOCUMENT_TYPE_VALUES } from './documentTypes.js';

/** Unified list+detail labels (AGR-01) — was diverging: detail said "Out for action". */
export const AGREEMENT_STATUS_META = Object.freeze({
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SENT: { label: 'Pending signature', tone: 'info' },
  PARTIALLY_SIGNED: { label: 'Partially signed', tone: 'warn' },
  COMPLETED: { label: 'Completed', tone: 'ok' },
  ACTIVE: { label: 'Active', tone: 'ok' },
  DECLINED: { label: 'Declined', tone: 'danger' },
  TERMINATED: { label: 'Terminated', tone: 'neutral' },
});

export const LOCAL_SIGNATURE_ROLES = Object.freeze([
  'HR',
  'Director Finance',
  'CFO',
  'CEO',
  'Legal',
  'Asset Manager',
  'Procurement',
  'Operations',
  'Verifier',
  'Other',
]);

let cached = null;

export function buildLocalAgreementsMetaFallback() {
  return {
    version: 'agreements-meta-local-fallback',
    documentTypes: [...DOCUMENT_TYPE_VALUES],
    statusMeta: AGREEMENT_STATUS_META,
    signatureRoles: [...LOCAL_SIGNATURE_ROLES],
    stickyStatuses: ['ACTIVE', 'TERMINATED'],
  };
}

export async function fetchAgreementsMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/agreements/meta');
    const data = res?.data || res;
    if (data?.statusMeta || data?.agreementStatuses) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalAgreementsMetaFallback();
  return cached;
}

export function clearAgreementsMetaCache() {
  cached = null;
}

export function agreementStatusLabel(status, meta = null) {
  const key = String(status || '').trim().toUpperCase();
  const map = meta?.statusMeta || AGREEMENT_STATUS_META;
  return map[key]?.label || key || '—';
}
