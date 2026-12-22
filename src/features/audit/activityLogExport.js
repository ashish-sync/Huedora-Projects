import { formatDateTime } from '../../shared/dateFormat.js';
import { describeActivity } from './activityLogCatalog.js';

const EXPORT_HEADERS = [
  'When',
  'Employee',
  'Title',
  'Summary',
  'Module',
  'Activity type',
  'Severity',
  'Status',
  'Source',
  'Record',
  'What changed (before → after)',
  'IP address',
  'Record ID',
  'Entry no.',
  'Event ID',
  'Action',
];

/** Max rows pulled for a filtered Activity Log CSV export. */
export const ACTIVITY_LOG_EXPORT_MAX_ROWS = 5000;

export function csvEscape(value) {
  const text = value == null ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** "Price: 100 → 120; Status: Open → Closed (+2 more)" for one cell. */
export function changeText(described) {
  const list = described.changes || [];
  const text = list.map((c) => `${c.label}: ${c.from} → ${c.to}`).join('; ');
  const more = Math.max(0, (described.changeCount || 0) - list.length);
  return more ? `${text} (+${more} more)` : text;
}

export function activityRowToExportCells(row) {
  const described = describeActivity(row);
  return [
    formatDateTime(row.at),
    described.employee,
    described.title,
    described.summary,
    described.moduleLabel,
    described.activityTypeLabel,
    described.severityLabel,
    described.status,
    described.sourceLabel,
    described.subject,
    changeText(described),
    described.ip,
    described.recordId,
    described.entryNumber ?? '',
    described.eventId,
    row.action || '',
  ];
}

export function buildActivityLogCsv(rows = []) {
  const lines = [EXPORT_HEADERS.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(activityRowToExportCells(row).map(csvEscape).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function activityLogExportFilename(filters = {}, now = new Date()) {
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const bits = ['activity-log', stamp];
  if (filters.from) bits.push(`from-${filters.from}`);
  if (filters.to) bits.push(`to-${filters.to}`);
  if (filters.status) bits.push(String(filters.status).toLowerCase());
  if (filters.module) bits.push(String(filters.module).toLowerCase());
  return `${bits.join('_')}.csv`;
}

export function downloadActivityLogCsv(csvText, fileName) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'activity-log.csv';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
