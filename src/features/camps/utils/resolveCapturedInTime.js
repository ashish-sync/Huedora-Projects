import { normalizeTimeOfDay } from '../../../shared/dateFormat.js';

function minutesOf(clock) {
  const hhmm = normalizeTimeOfDay(clock);
  if (!hhmm) return null;
  const [hours, minutes] = hhmm.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * In Time from GPS / manual entry: max(actual capture clock, camp start).
 * Third arg kept for call-site compatibility (campDate no longer gates behavior).
 */
export function resolveCapturedInTime(actualClock, campStartTime, _campDateOrCamp = null) {
  const actual = normalizeTimeOfDay(actualClock);
  if (!actual) return '';
  const start = normalizeTimeOfDay(campStartTime);
  if (!start) return actual;
  const actualMins = minutesOf(actual);
  const startMins = minutesOf(start);
  if (actualMins == null || startMins == null) return actual;
  return actualMins < startMins ? start : actual;
}
