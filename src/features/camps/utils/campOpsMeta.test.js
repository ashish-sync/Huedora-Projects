/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildLocalCampOpsMetaFallback,
  closureTypesForStageFromMeta,
} from './campOpsMeta.js';
import { CAMP_LIFECYCLE_STAGES } from '../constants/campLifecycle.js';

describe('campOpsMeta (W1 client)', () => {
  it('local fallback matches four lifecycle stages and calendar profiles', () => {
    const meta = buildLocalCampOpsMetaFallback();
    expect(meta.lifecycleStages.map((s) => s.id)).toEqual(
      CAMP_LIFECYCLE_STAGES.map((s) => s.id)
    );
    expect(meta.workingCalendars.profiles.request_review.workStartHour).toBe(9);
    expect(meta.workingCalendars.profiles.advance_booking.requiredWorkingHours).toBe(18);
    expect(meta.workingCalendars.profiles.camp_cycle_kpi.goodMaxHours).toBe(16);
  });

  it('closure stage gates match Server CAMP-005 policy', () => {
    const meta = buildLocalCampOpsMetaFallback();
    expect(closureTypesForStageFromMeta(meta, 'request')).toEqual(['Refused']);
    expect(closureTypesForStageFromMeta(meta, 'execution')).toEqual([
      'Cancelled by Tylo',
      'Cancelled by Client',
    ]);
    expect(closureTypesForStageFromMeta(meta, 'financial')).toEqual([]);
  });
});
