import { normalizeTimeOfDay } from '../../../shared/dateFormat.js';
import { isOnOrAfterCampOpsRulesCutover } from './campOpsRulesCutover.js';

function minutesOf(clock) {
  const hhmm = normalizeTimeOfDay(clock);
  if (!hhmm) return null;
  const [hours, minutes] = hhmm.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * In Time from GPS / manual entry.
 * On/after cutover: max(actual capture clock, camp start).
 * Before cutover / missing campDate: store actual clock only (legacy).
 */
export function resolveCapturedInTime(actualClock, campStartTime, campDateOrCamp = null) {
  const actual = normalizeTimeOfDay(actualClock);
  if (!actual) return '';
  if (!isOnOrAfterCampOpsRulesCutover(campDateOrCamp)) return actual;
  const start = normalizeTimeOfDay(campStartTime);
  if (!start) return actual;
  const actualMins = minutesOf(actual);
  const startMins = minutesOf(start);
  if (actualMins == null || startMins == null) return actual;
  return actualMins < startMins ? start : actual;
}
