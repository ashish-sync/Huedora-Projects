/**
 * Client consumer for GET /logistics/meta inOut slice (W2 LOG-01 / LOG-02 / LOG-04).
 */

import { api } from './api.js';
import { PRODUCT_TYPES } from './productTypes.js';

let cachedInOut = null;

export const LOCAL_OUTWARD_DISPATCH_STATUSES = Object.freeze([
  'Open',
  'Packed',
  'POD Booked',
  'Delivered',
  'RTO',
  'Closed',
]);

export const LOCAL_OUTWARD_TERMINAL = Object.freeze(['Delivered', 'RTO', 'Closed']);

export const LOCAL_GOODS_ISSUE_PIPELINE_STAGES = Object.freeze([
  { id: 'booked', label: 'Booked' },
  { id: 'approved', label: 'Approved' },
  { id: 'packed', label: 'Packed' },
  { id: 'pod', label: 'POD Booked' },
  { id: 'delivery', label: 'In transit' },
  { id: 'outcome', label: 'Outcome' },
]);

export function buildLocalLogisticsInOutFallback() {
  return {
    productTypes: [...PRODUCT_TYPES],
    outwardDispatchStatuses: [...LOCAL_OUTWARD_DISPATCH_STATUSES],
    outwardDeliveryOutcomes: [...LOCAL_OUTWARD_TERMINAL],
    outwardTerminalDispatchStatuses: [...LOCAL_OUTWARD_TERMINAL],
    goodsIssuePipelineStages: [...LOCAL_GOODS_ISSUE_PIPELINE_STAGES],
  };
}

export async function fetchLogisticsInOutMeta({ force = false } = {}) {
  if (!force && cachedInOut) return cachedInOut;
  try {
    const res = await api('/logistics/meta');
    const inOut = res?.data?.inOut || res?.inOut;
    if (inOut?.productTypes?.length) {
      cachedInOut = inOut;
      return inOut;
    }
  } catch {
    // fall through
  }
  cachedInOut = buildLocalLogisticsInOutFallback();
  return cachedInOut;
}

export function clearLogisticsMetaCache() {
  cachedInOut = null;
}

/** Prefer Server meta product types; fall back to Client PRODUCT_TYPES. */
export function resolveProductTypesFromMeta(inOut) {
  if (Array.isArray(inOut?.productTypes) && inOut.productTypes.length) {
    return [...inOut.productTypes];
  }
  return [...PRODUCT_TYPES];
}
