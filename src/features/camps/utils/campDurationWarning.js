import { formatDurationHhMm } from '../../../shared/dateFormat.js';
import { computeDurationHours } from './campSchedule';

export function getCampDurationHours(row = {}) {
  const fromField = Number(row.durationHours);
  if (Number.isFinite(fromField) && fromField > 0) return fromField;
  if (row.startTime && row.endTime) {
    const computed = computeDurationHours(row.startTime, row.endTime);
    if (Number.isFinite(computed) && computed > 0) return computed;
  }
  return null;
}

export function isCampDurationOutOfRange(durationHours) {
  return Number.isFinite(durationHours) && (durationHours < 2 || durationHours > 8);
}

export function campDurationConfirmMessage(durationHours, { plural = false } = {}) {
  if (!isCampDurationOutOfRange(durationHours)) return '';
  const label = formatDurationHhMm(durationHours) || String(durationHours);
  return `Camp duration is ${label}. Typical camps run 02:00–08:00. Continue${plural ? ' creating camp(s)' : ''}?`;
}

export function pastePreviewDurationConfirmMessage(bodyPreview = []) {
  const creatable = bodyPreview.filter(
    (entry) => (entry.creationEligible || entry.valid || entry.partial)
      && !entry.duplicateOf
      && entry.row,
  );
  const outOfRange = creatable
    .map((entry) => getCampDurationHours(entry.row))
    .filter((hours) => isCampDurationOutOfRange(hours));
  if (!outOfRange.length) return '';
  const unique = [...new Set(outOfRange)];
  const sample = unique.slice(0, 3).map((hours) => formatDurationHhMm(hours) || String(hours)).join(', ');
  const suffix = unique.length > 3 ? '…' : '';
  return `${creatable.length > 1 ? 'Some camps have' : 'Camp has'} duration outside 02:00–08:00 (${sample}${suffix}). Continue creating camp(s)?`;
}
