/**
 * Client consumer for GET /assets/meta (W3 AST-01).
 */

import { api } from '../../shared/api.js';

export const LOCAL_ASSET_STATUSES = Object.freeze([
  'Purchased',
  'Received',
  'Warehouse',
  'Available',
  'Assigned',
  'Verified',
  'Maintenance',
  'Repair',
  'Retired',
  'Disposed',
]);

export const LOCAL_ASSET_TRANSITIONS = Object.freeze({
  Purchased: ['Received'],
  Received: ['Warehouse'],
  Warehouse: ['Available', 'Retired'],
  Available: ['Assigned', 'Retired', 'Maintenance', 'Repair'],
  Assigned: ['Verified', 'Maintenance', 'Repair', 'Retired', 'Available'],
  Verified: ['Assigned', 'Maintenance', 'Repair', 'Retired'],
  Maintenance: ['Warehouse', 'Available', 'Assigned'],
  Repair: ['Warehouse', 'Available', 'Assigned', 'Retired'],
  Retired: ['Disposed'],
  Disposed: [],
});

let cached = null;

export function buildLocalAssetsMetaFallback() {
  return {
    version: 'assets-meta-local-fallback',
    assetStatuses: [...LOCAL_ASSET_STATUSES],
    assetTransitions: { ...LOCAL_ASSET_TRANSITIONS },
  };
}

export async function fetchAssetsMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/assets/meta');
    const data = res?.data || res;
    if (data?.assetStatuses) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalAssetsMetaFallback();
  return cached;
}

export function clearAssetsMetaCache() {
  cached = null;
}
