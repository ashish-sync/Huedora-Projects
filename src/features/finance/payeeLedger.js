export const PAYMENT_TYPES = [
  { id: 'camp', label: 'Camp' },
  { id: 'vendor_bill', label: 'Vendor Bill' },
  { id: 'reimbursement', label: 'Reimbursement' },
];

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const compact = (value) => String(value || '').toLowerCase().replace(/[\s-]+/g, '');

export function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function financialYearLabel(year) {
  return year === 'all' ? 'All years' : `FY ${year}`;
}

/**
 * Search by PAN, payee or other name shows the payee in full. A match on one payment
 * (UTR, reference) also shows the payee in full, so the total is always the real total.
 * Choosing a type narrows the payments and the total to that type.
 */
export function filterLedgerPayees(payees = [], { q = '', type = '' } = {}) {
  const needle = compact(q);
  return (payees || []).flatMap((payee) => {
    const hit = !needle
      || [payee.pan, payee.payeeName, ...(payee.otherNames || [])].some((text) => compact(text).includes(needle))
      || payee.payments.some((row) =>
        [row.transactionId, row.sourceRef, row.description].some((text) => compact(text).includes(needle)));
    if (!hit) return [];
    if (!type) return [payee];
    const payments = payee.payments.filter((row) => row.sourceType === type);
    if (!payments.length) return [];
    const total = round2(payee.byType[type]);
    return [{ ...payee, payments, total, byType: { [type]: total }, lastPaidOn: payments[0].paidOn }];
  });
}

export function sumLedger(payees = []) {
  const byType = Object.fromEntries(PAYMENT_TYPES.map(({ id }) => [
    id, round2(payees.reduce((sum, payee) => sum + (payee.byType[id] || 0), 0)),
  ]));
  return {
    byType,
    total: round2(payees.reduce((sum, payee) => sum + payee.total, 0)),
    panMissing: payees.filter((payee) => payee.panMissing).length,
  };
}
