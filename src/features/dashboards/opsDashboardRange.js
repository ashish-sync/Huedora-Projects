import { getQuickDateRange } from '../camps/utils/dateRange.js';

/** Date presets shared by the Operations Dashboard overview and module review. */

function toYmd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

export const OPS_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'month', label: 'This month' },
  { id: '30', label: 'Last 30 days' },
  { id: '90', label: 'Last 90 days' },
  { id: 'all', label: 'All time' },
];

export function rangeForPreset(id) {
  const now = daysAgo(0);
  if (id === 'all') return { from: '', to: '' };
  if (id === 'month') return { from: toYmd(new Date(now.getFullYear(), now.getMonth(), 1)), to: toYmd(now) };
  if (id === '30') return { from: toYmd(daysAgo(29)), to: toYmd(now) };
  if (id === '90') return { from: toYmd(daysAgo(89)), to: toYmd(now) };
  if (id === 'today' || id === 'yesterday' || id === 'tomorrow') {
    const range = getQuickDateRange(id);
    return { from: range.dateFrom, to: range.dateTo };
  }
  return null;
}

export function detectPreset(from, to) {
  const match = OPS_PRESETS.find((p) => {
    const r = rangeForPreset(p.id);
    return r.from === (from || '') && r.to === (to || '');
  });
  return match ? match.id : 'custom';
}

export function initialRangeFromSearch(searchParams) {
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const preset = searchParams.get('preset') || '';
  if (from || to) return { from, to, preset: preset || detectPreset(from, to) };
  const ranged = rangeForPreset(preset);
  if (ranged) return { ...ranged, preset };
  return { ...rangeForPreset('month'), preset: 'month' };
}

export function applyRangeToParams(params, from, to, preset) {
  for (const [key, value] of [['from', from], ['to', to], ['preset', preset]]) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return params;
}
