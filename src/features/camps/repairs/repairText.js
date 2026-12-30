/** Repairs in words, for the screen and the export. */
export const VIEWS = [
  { value: '', label: 'All Results' },
  { value: 'open', label: 'Needs staff' },
  { value: 'left', label: 'Left as it was' },
  { value: 'repaired', label: 'Repaired' },
];

const rupees = (value) => `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Still without an HCW: someone has to assign one. */
export const needsStaff = (row) => row.repair === 'hcw' && row.result === 'left' && !row.hcwName
  && !['cancelled', 'rejected'].includes(row.status);

export function repairResult(row) {
  if (row.result === 'repaired') return { label: 'Repaired', tone: 'ok' };
  return needsStaff(row) ? { label: 'Needs staff', tone: 'warn' } : { label: 'Left as it was', tone: 'neutral' };
}

export function describeRepair(row) {
  if (row.repair !== 'hcw') {
    return row.result === 'repaired'
      ? `Overtime corrected from ${rupees(row.before)} to ${rupees(row.after)}${row.repair === 'times' ? ', for the In and Out Time the camp has now' : ''}.`
      : `Overtime stays at ${rupees(row.before)} (exact amount ${rupees(row.after)}): ${row.reason}.`;
  }
  if (row.result === 'repaired') {
    return row.cause === 'cancelled'
      ? 'Cancelled camp: the HCW’s name was put back on record.'
      : 'The HCW was removed by a date or time change and has been put back.';
  }
  const settled = row.hcwName ? ' Staff have assigned an HCW since.' : '';
  return `The HCW was not put back: ${row.reason}.${settled}`;
}

export function matchesRepair(row, { search = '', dateFrom = '', dateTo = '', view = '' }) {
  if (view === 'open' ? !needsStaff(row) : view && row.result !== view) return false;
  if ((dateFrom && row.campDate < dateFrom) || (dateTo && row.campDate > dateTo)) return false;
  const text = [row.campId, row.clientName, row.division, row.hcwName].join(' ').toLowerCase();
  return text.includes(search.trim().toLowerCase());
}
