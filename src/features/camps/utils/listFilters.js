import { formatDateDDMMYYYY } from './dateFormat.js';

/** The search and dates in use, as removable chips for CampsFilters. */
export function listChips({ search, dateFrom, dateTo }, change) {
  const day = (value) => (value ? formatDateDDMMYYYY(value) : '…');
  return [
    search && { key: 'search', label: `Search: ${search}`, onRemove: () => change({ search: '' }) },
    (dateFrom || dateTo) && { key: 'dates', label: `Dates: ${day(dateFrom)} → ${day(dateTo)}`, onRemove: () => change({ dateFrom: '', dateTo: '' }) },
  ].filter(Boolean);
}

export const toggled = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
