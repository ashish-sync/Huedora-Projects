import { describe, expect, it } from 'vitest';
import {
  CAMP_OPS_RULES_CUTOVER_DATE,
  CAMP_OPS_RULES_CUTOVER_SUNSET_DATE,
  isCampOpsRulesCutoverSunsetReached,
  isOnOrAfterCampOpsRulesCutover,
  normalizeCampDateKey,
} from './campOpsRulesCutover.js';

describe('campOpsRulesCutover', () => {
  it('uses 2026-12-01 cutover and 2026-12-10 sunset', () => {
    expect(CAMP_OPS_RULES_CUTOVER_DATE).toBe('2026-12-01');
    expect(CAMP_OPS_RULES_CUTOVER_SUNSET_DATE).toBe('2026-12-10');
  });

  it('normalizes ISO and DD/MM/YYYY without timezone shift', () => {
    expect(normalizeCampDateKey('2026-12-01')).toBe('2026-12-01');
    expect(normalizeCampDateKey('2026-12-01T00:00:01+05:30')).toBe('2026-12-01');
    expect(normalizeCampDateKey('01/12/2026')).toBe('2026-12-01');
    expect(normalizeCampDateKey('30/11/2026')).toBe('2026-11-30');
  });

  it('fails closed for blank/invalid dates before sunset', () => {
    const beforeSunset = new Date('2026-12-09T12:00:00+05:30');
    expect(isOnOrAfterCampOpsRulesCutover('', beforeSunset)).toBe(false);
    expect(isOnOrAfterCampOpsRulesCutover(null, beforeSunset)).toBe(false);
    expect(isOnOrAfterCampOpsRulesCutover('not-a-date', beforeSunset)).toBe(false);
    expect(isOnOrAfterCampOpsRulesCutover({}, beforeSunset)).toBe(false);
  });

  it('applies new rules on/after 01-12-2026 only before sunset', () => {
    const beforeSunset = new Date('2026-12-09T12:00:00+05:30');
    expect(isOnOrAfterCampOpsRulesCutover('2026-11-30', beforeSunset)).toBe(false);
    expect(isOnOrAfterCampOpsRulesCutover('2026-12-01', beforeSunset)).toBe(true);
    expect(isOnOrAfterCampOpsRulesCutover({ campDate: '01/12/2026' }, beforeSunset)).toBe(true);
  });

  it('auto-disables the temporary gate on/after 10-12-2026 IST', () => {
    const onSunset = new Date('2026-12-10T00:00:00+05:30');
    expect(isCampOpsRulesCutoverSunsetReached(onSunset)).toBe(true);
    expect(isOnOrAfterCampOpsRulesCutover('2026-11-30', onSunset)).toBe(true);
    expect(isOnOrAfterCampOpsRulesCutover('', onSunset)).toBe(true);
  });
});
