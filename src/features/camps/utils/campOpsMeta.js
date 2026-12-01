/**
 * Client consumer for GET /camp-ops/meta (W1).
 * Server remains authoritative; local constants are fallback when meta is unavailable.
 */

import { api } from '../../../shared/api.js';
import { CAMP_LIFECYCLE_STAGES, CHARGEABLE_STATUSES } from '../constants/campLifecycle.js';
import { CAMP_CLOSURE_TAXONOMY } from '../constants/campClosure.js';

let cachedMeta = null;
let inflight = null;

/** Local fallback — mirrors Server buildCampOpsMeta shape for offline / failed fetch. */
export function buildLocalCampOpsMetaFallback() {
  return {
    version: 'camp-ops-meta-local-fallback',
    lifecycleStages: CAMP_LIFECYCLE_STAGES,
    chargeableStatuses: CHARGEABLE_STATUSES,
    closureTaxonomy: CAMP_CLOSURE_TAXONOMY,
    closureTypesByStage: {
      request: ['Refused'],
      assignment: ['Refused'],
      execution: ['Cancelled by Tylo', 'Cancelled by Client'],
      financial: [],
    },
    workingCalendars: {
      profiles: {
        request_review: { workStartHour: 9, workEndHour: 19, slaWorkingHours: 6 },
        advance_booking: { workStartHour: 10, workEndHour: 19, requiredWorkingHours: 18 },
        camp_cycle_kpi: { workStartHour: 10, workEndHour: 19, goodMaxHours: 16, averageMaxHours: 32 },
      },
    },
    financeSettlementChecklist: [],
  };
}

export function clearCampOpsMetaCache() {
  cachedMeta = null;
  inflight = null;
}

/**
 * Fetch Camp One workflow meta (cached). Falls back to local constants on error.
 */
export async function fetchCampOpsMeta({ force = false } = {}) {
  if (!force && cachedMeta) return cachedMeta;
  if (!force && inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await api('/camp-ops/meta');
      const data = res?.data || res;
      if (data?.lifecycleStages) {
        cachedMeta = data;
        return data;
      }
    } catch {
      // fall through to local
    }
    const fallback = buildLocalCampOpsMetaFallback();
    cachedMeta = fallback;
    return fallback;
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export function closureTypesForStageFromMeta(meta, stage) {
  const key = String(stage || 'request').trim();
  const map = meta?.closureTypesByStage || buildLocalCampOpsMetaFallback().closureTypesByStage;
  return [...(map[key] || map.request || [])];
}
