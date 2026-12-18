import { formatDate } from '../../shared/dateFormat.js';

const DATE = 'finance-payout-col-date';
const REF = 'finance-payout-col-date finance-payout-col-ref';
const category = (row) => row.description;
const payee = (row) => row.payeeName || row.hcwName;
const date = (label) => ({ label, className: DATE, value: (row) => (row.campDate ? formatDate(row.campDate) : '') });
const reference = (label) => ({ label, className: REF, value: (row) => row.campId });
const text = (label, value) => ({ label, value });
const client = text('Client', (row) => row.clientName);
const division = text('Division', (row) => row.campaignType);
/** `kind: 'amount'` is the button that opens the payment panel. */
const amount = { label: 'Amount', kind: 'amount' };
const money = (label, key) => ({ label, kind: 'money', value: (row) => row[key] });

/** Table columns for each payout type, in display order. '' is a mixed list. */
export const PAYOUT_COLUMNS = {
  camp: [
    date('Camp Date'), client, text('Method', (row) => row.campaignName), amount,
    text('Payee Name', payee), division, reference('Camp ID'),
  ],
  vendor_bill: [
    date('Bill Date'), text('Vendor', payee), text('Category', category), amount,
    money('Paid', 'paidAmount'), money('Balance', 'balance'), reference('Bill Number'),
  ],
  reimbursement: [
    date('Expense Date'), text('Payee Name', payee), text('Category', category), client,
    amount, reference('Request Number'),
  ],
  '': [
    text('Type', (row) => row.payoutTypeLabel || 'Camp'), date('Date'), client,
    { ...text('Method / Category', (row) => row.campaignName || row.description), headClass: 'finance-payout-head-wrap' }, amount,
    text('Payee Name', payee), division, reference('Reference'),
  ],
};

/** Follows the rows on screen, so headings never disagree with the list while a filter loads. */
export function payoutColumnsFor(rows = [], typeFilter = '') {
  const types = new Set(rows.map((row) => row.payoutType || 'camp'));
  const type = types.size === 1 ? [...types][0] : types.size ? '' : typeFilter || 'camp';
  return PAYOUT_COLUMNS[type] || PAYOUT_COLUMNS[''];
}
