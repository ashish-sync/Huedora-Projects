/** Keeps the applied Sab Theek filters until they are changed or Reset, like Manage Camps: for this browser tab. */
import { todayIso } from '../utils/dateFormat.js';

const STORAGE_KEY = 'campOps:monitoringFilters';
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** What was applied last, or null. Only values the page still offers are used. */
export function readMonitoringFilters(empty, options) {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
    if (!saved) return null;
    const next = { ...empty, hcw: String(saved.hcw || '') };
    for (const [key, list] of Object.entries(options)) {
      if (list.some((option) => option.value === saved[key])) next[key] = saved[key];
    }
    if (isDay(saved.dateFrom) && isDay(saved.dateTo)) Object.assign(next, { dateFrom: saved.dateFrom, dateTo: saved.dateTo });
    return next;
  } catch {
    return null;
  }
}

/** "Today" is kept as today, not as its date, so the page moves on with the day. */
export function writeMonitoringFilters({ dateFrom, dateTo, ...rest }) {
  const today = todayIso();
  const dates = dateFrom === today && dateTo === today ? {} : { dateFrom, dateTo };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, ...dates }));
  } catch {
    // Storage may be blocked or full; the filters still work, they are just not kept.
  }
}

export function clearMonitoringFilters() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // As above.
  }
}
