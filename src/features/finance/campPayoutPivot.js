export const PAYOUT_PIVOT_DIMENSIONS = [
  {
    id: 'type',
    label: 'Type',
    getKey: (row) => row.payoutTypeLabel || 'Camp',
    getLabel: (key) => key,
  },
  {
    id: 'client',
    label: 'Client',
    getKey: (row) => String(row.clientName || '').trim() || '—',
    getLabel: (key) => key,
  },
  {
    id: 'method',
    label: 'Method',
    getKey: (row) => String(row.campaignName || '').trim() || '—',
    getLabel: (key) => key,
  },
  {
    id: 'role',
    label: 'HCW Role',
    getKey: (row) => String(row.hcwCategory || '').trim() || '—',
    getLabel: (key) => key,
  },
  {
    id: 'hcw',
    label: 'Payee',
    getKey: (row) => String(row.payeeName || row.hcwName || '').trim() || '—',
    getLabel: (key) => key,
  },
  {
    id: 'division',
    label: 'Division',
    getKey: (row) => String(row.campaignType || '').trim() || '—',
    getLabel: (key) => key,
  },
];

export function getPivotDimension(id) {
  return PAYOUT_PIVOT_DIMENSIONS.find((dim) => dim.id === id) || null;
}

function sumPayout(rows = []) {
  return Math.round(
    rows.reduce((sum, row) => sum + (Number(row.totalPayout) || 0), 0) * 100,
  ) / 100;
}

/** What is still owed: part payments already made are not counted as due. */
function sumDue(rows = []) {
  return Math.round(rows.reduce((sum, row) => {
    const total = Number(row.totalPayout) || 0;
    return sum + Math.max(0, row.balance == null ? total - (Number(row.paidAmount) || 0) : Number(row.balance) || 0);
  }, 0) * 100) / 100;
}

function unpaidRows(rows = []) {
  return rows.filter((row) => String(row.financePaymentStatus || '') !== 'paid');
}

function newestFirst(rows = []) {
  return [...rows].sort((a, b) =>
    String(b.submittedToFinanceAt || '').localeCompare(String(a.submittedToFinanceAt || '')),
  );
}

/**
 * Queue rows with totals, optionally grouped by one dimension.
 * No groupBy (No Filter) → `groups` is empty and the page lists `rows` directly.
 */
export function buildPayoutPivotGroups(rows = [], groupBy = '') {
  const dimension = getPivotDimension(groupBy);
  const sorted = newestFirst(rows);

  const byKey = new Map();
  if (dimension) {
    for (const row of sorted) {
      const key = dimension.getKey(row);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(row);
    }
  }

  const groups = Array.from(byKey.entries())
    .map(([key, groupRows]) => {
      const unpaid = unpaidRows(groupRows);
      return {
        id: `${dimension.id}:${key}`,
        key,
        label: dimension.getLabel(key),
        rows: groupRows,
        campCount: groupRows.length,
        unpaidCount: unpaid.length,
        totalPayout: sumPayout(groupRows),
        unpaidPayout: sumDue(unpaid),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));

  return {
    rows: sorted,
    groups,
    totals: {
      campCount: rows.length,
      unpaidCount: unpaidRows(rows).length,
      totalPayout: sumPayout(rows),
      unpaidPayout: sumDue(unpaidRows(rows)),
    },
  };
}

export function formatInr(amount) {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
}
