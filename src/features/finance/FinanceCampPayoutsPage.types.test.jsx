import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatInr } from './campPayoutPivot.js';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ROWS = vi.hoisted(() => [
  { _id: 'c1', payoutType: 'camp', payoutTypeLabel: 'Camp', campId: 'CAMP-1', payeeName: 'Worker A', totalPayout: 1000, balance: 1000, financePaymentStatus: 'not_paid', canPay: true },
  { _id: 'b1', payoutType: 'vendor_bill', payoutTypeLabel: 'Vendor Bill', campId: 'B-7', payeeName: 'A Traders', totalPayout: 2000, paidAmount: 500, balance: 1500, transactionId: 'OLD', financePaymentStatus: 'under_review', canPay: true, updatedAt: 'T1' },
  { _id: 'b2', payoutType: 'vendor_bill', payoutTypeLabel: 'Vendor Bill', campId: 'B-8', payeeName: 'B Traders', totalPayout: 900, balance: 900, financePaymentStatus: 'not_paid', canPay: false, payBlockedReason: 'Someone else must pay it.' },
  { _id: 'r1', payoutType: 'reimbursement', payoutTypeLabel: 'Reimbursement', campId: 'F-3', payeeName: 'Office Staff', totalPayout: 700, balance: 700, financePaymentStatus: 'not_paid', canPay: true },
  { _id: 'c2', payoutType: 'camp', payoutTypeLabel: 'Camp', campId: 'CAMP-2', payeeName: 'Worker B', totalPayout: 600, paidAmount: 600, balance: 0, transactionId: 'U-2', paymentRemark: 'Old note', financeProcessedAt: '2026-12-01', financePaymentStatus: 'paid', canPay: true },
  { _id: 'c3', payoutType: 'camp', payoutTypeLabel: 'Camp', campId: 'CAMP-3', payeeName: 'Worker C', totalPayout: 300, paidAmount: 300, balance: 0, transactionId: 'U-3', financeProcessedAt: '2026-12-01', financePaymentStatus: 'paid', canPay: false, payBlockedReason: 'Only an Admin can change it.' },
]);
const posts = vi.hoisted(() => []);
const gets = vi.hoisted(() => []);
const server = vi.hoisted(() => ({ meta: undefined }));

vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, user: {} }) }));
vi.mock('../../shared/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: vi.fn(async (path, opts) => {
    if (opts?.method) posts.push([opts.method, path, opts.body]);
    else gets.push(path);
    const type = /type=(\w+)/.exec(path)?.[1];
    if (!path.includes('payout-queue')) return { data: {} };
    return { data: ROWS.filter((row) => !type || row.payoutType === type), meta: server.meta?.(new URLSearchParams(path.split('?')[1])) };
  }),
  downloadExcel: vi.fn(),
}));

const { downloadExcel } = await import('../../shared/api.js');
const { default: FinanceCampPayoutsPage } = await import('./FinanceCampPayoutsPage.jsx');

beforeEach(() => {
  posts.length = 0;
  gets.length = 0;
  server.meta = undefined;
  downloadExcel.mockClear();
});
afterEach(cleanup);

async function open(ref) {
  render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
  const row = (await screen.findByText(ref)).closest('tr');
  fireEvent.click(row.querySelector('.finance-payout-amount-btn'));
  return row;
}
const pickDate = (value) => {
  const input = screen.getByLabelText('Payment Date');
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const pickTds = (label) => {
  const input = screen.getByLabelText('TDS Rate');
  if (input.tagName === 'SELECT') fireEvent.change(input, { target: { value: label.replace('%', '') } });
  else {
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.click(screen.getByText(label));
  }
};
const pay = () => {
  pickDate('02-12-2026');
  fireEvent.change(screen.getByLabelText('Transaction ID / UTR'), { target: { value: 'NEW-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
};

describe('One payout queue for every type', () => {
  it('adds only this payment to a part-paid vendor bill', async () => {
    const row = await open('B-7');
    expect(row.querySelector('input[type=checkbox]').disabled).toBe(true);
    const amount = screen.getByLabelText('Pay Now');
    expect(amount.value).toBe('1500');
    // The earlier UTR is not reused for a new payment.
    expect(screen.getByLabelText('Transaction ID / UTR').value).toBe('');
    expect(screen.getByText(/already paid. Enter only this payment/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Return to Camp One/ })).toBeNull();

    fireEvent.change(amount, { target: { value: '1600' } });
    pay();
    expect(screen.getByText(/left to pay/)).toBeTruthy();
    expect(posts).toEqual([]);

    fireEvent.change(amount, { target: { value: '1000' } });
    pay();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0].slice(0, 2)).toEqual(['POST', '/finance/vendor-bills/b1/pay']);
    expect(posts[0][2]).toMatchObject({ paidAmount: 1000, transactionId: 'NEW-1', expectedUpdatedAt: 'T1' });
    expect(await screen.findByText('Vendor Bill B-7 payment saved: Partially Paid.')).toBeTruthy();
  });

  it('pays a reimbursement through its request', async () => {
    await open('F-3');
    expect(screen.getByText(/Saving closes this reimbursement/)).toBeTruthy();
    pay();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0].slice(0, 2)).toEqual(['POST', '/asset-requests/r1/process']);
    expect(posts[0][2]).toMatchObject({ processAmount: 700, processReference: 'NEW-1' });
  });

  it('matches the headings to the type listed', async () => {
    await open('B-7');
    const headings = () => [...document.querySelectorAll('.list-table thead th')].slice(1).map((th) => th.textContent);
    expect(headings()).toEqual(['Type', 'Date', 'Client', 'Method / Category', 'Amount', 'Payee Name', 'Division', 'Reference']);
    const expected = {
      camp: ['Camp Date', 'Client', 'Method', 'Amount', 'Payee Name', 'Division', 'Camp ID'],
      vendor_bill: ['Bill Date', 'Vendor', 'Category', 'Amount', 'Paid', 'Balance', 'Bill Number'],
      reimbursement: ['Expense Date', 'Payee Name', 'Category', 'Client', 'Amount', 'Request Number'],
    };
    for (const [type, labels] of Object.entries(expected)) {
      fireEvent.change(screen.getByLabelText('Payout type'), { target: { value: type } });
      await waitFor(() => expect(headings()).toEqual(labels));
    }
    fireEvent.change(screen.getByLabelText('Payout type'), { target: { value: 'vendor_bill' } });
    const row = (await screen.findByText('B-7')).closest('tr');
    expect([...row.children].slice(4).map((td) => td.textContent)).toEqual(['₹2,000.00', '₹500.00', '₹1,500.00', 'B-7']);
  });

  it('explains why a bill cannot be paid, and filters by type', async () => {
    await open('B-8');
    expect(screen.getByText('Someone else must pay it.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save payment' })).toBeNull();
    expect(screen.getByLabelText('Pay Now').disabled).toBe(true);
    // Mixed types use neutral headings; the amount due leaves out what is already paid.
    expect(screen.getByRole('columnheader', { name: 'Reference' })).toBeTruthy();
    expect(screen.getByText('₹4,100.00')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Payout type'), { target: { value: 'reimbursement' } });
    await waitFor(() => expect(gets.some((path) => path.includes('type=reimbursement'))).toBe(true));
  });
});

describe('Payment date and finished payments', () => {
  it('starts without a payment date and will not save until one is picked', async () => {
    await open('CAMP-1');
    expect(screen.getByLabelText('Payment Date').value).toBe('');
    fireEvent.change(screen.getByLabelText('Transaction ID / UTR'), { target: { value: 'NEW-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(screen.getByText('Select the Payment Date before saving.')).toBeTruthy();
    expect(posts).toEqual([]);
    pay();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0][2]).toMatchObject({ paymentDate: '2026-12-02', transactionId: 'NEW-1' });
  });

  it('works out TDS and what to send to the bank, and saves the rate', async () => {
    await open('CAMP-1');
    const cell = (label) => screen.getByText(label).parentElement.textContent;
    expect(cell('TDS Amount')).toContain('—');
    const paid = Number(screen.getByLabelText('Paid Amount').value);
    pickTds('10%');
    expect(cell('TDS Amount')).toContain(formatInr(paid / 10));
    expect(cell('Transfer to Bank Now')).toContain(formatInr(paid * 0.9));
    pay();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0][2]).toMatchObject({ paidAmount: paid, tdsRate: '10' });
  });

  it('will not pay camps together when one is already paid', async () => {
    await open('CAMP-1');
    fireEvent.click(screen.getByRole('checkbox', { name: /CAMP-1/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /CAMP-2/ }));
    expect(screen.getByText(/1 of these camps is already paid/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Pay 2/ })).toBeNull();
  });

  it('shows the status now beside the status after payment', async () => {
    await open('CAMP-1');
    expect(screen.getByText('Status Now').parentElement.textContent).toContain('Not Paid');
    expect(screen.getByText('Status After Payment').parentElement.textContent).toContain('Paid in Full');
  });

  it('lets an Admin correct a finished payment, and locks it for others', async () => {
    await open('CAMP-2');
    expect(screen.getByLabelText('Payment Date').value).toBe('01-12-2026');
    fireEvent.change(screen.getByLabelText('Payment Remark'), { target: { value: 'New note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual(['PATCH', '/finance/camp-payouts/c2', { paidAmount: 600, transactionId: 'U-2', paymentRemark: 'New note', paymentDate: '2026-12-01', tdsRate: '' }]);
    cleanup();
    await open('CAMP-3');
    expect(screen.getByText('Only an Admin can change it.')).toBeTruthy();
    expect(screen.getByLabelText('Paid Amount').disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });
});

describe('Payout queue pages and dates', () => {
  const queueGets = () => gets.filter((path) => path.includes('payout-queue')).map((path) => new URLSearchParams(path.split('?')[1]));
  const last = () => queueGets().at(-1);
  const pagedMeta = (params) => ({
    page: Number(params.get('page')), limit: Number(params.get('limit')), total: 120, pages: 3,
    totals: { campCount: 120, unpaidCount: 90, totalPayout: 500000, unpaidPayout: 300000 },
    groups: params.get('groupBy') ? { Camp: { campCount: 80, unpaidCount: 60, totalPayout: 80000, unpaidPayout: 60000 } } : undefined,
  });

  it('moves between pages, with totals for the whole queue', async () => {
    server.meta = pagedMeta;
    render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
    await screen.findByText('Page 1 of 3');
    expect(screen.getByText('₹5,00,000.00')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /CAMP-1/ }));
    expect(screen.getByText('Selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 3');
    expect(last().get('page')).toBe('2');
    // Camps ticked on another page are not carried into a payment
    expect(screen.queryByText('Selected')).toBeNull();

    // A filter starts again at page 1
    fireEvent.change(screen.getByLabelText('Payout status'), { target: { value: 'not_paid' } });
    await screen.findByText('Page 1 of 3');
    await waitFor(() => expect(last().get('status')).toBe('not_paid'));
    expect(last().get('page')).toBe('1');
  });

  it('shows whole-group figures when a group runs over pages', async () => {
    server.meta = pagedMeta;
    render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
    await screen.findByText('Page 1 of 3');
    fireEvent.change(screen.getByLabelText('Group by'), { target: { value: 'type' } });
    expect(await screen.findByText(/80 items · 60 unpaid/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Select unpaid on this page' })).toBeTruthy();
  });

  it('filters by the dates picked, and the Excel uses them without a page', async () => {
    server.meta = pagedMeta;
    render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
    await screen.findByText('Page 1 of 3');
    const type = (label, value) => {
      const input = screen.getByLabelText(label);
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    };
    type('From date', '01-12-2026');
    type('To date', '15-12-2026');
    await waitFor(() => expect(last().get('dateTo')).toBe('2026-12-15'));
    expect(last().get('dateFrom')).toBe('2026-12-01');

    await waitFor(() => expect(screen.getByRole('button', { name: 'Download Excel' }).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    await waitFor(() => expect(downloadExcel).toHaveBeenCalled());
    const sent = new URLSearchParams(downloadExcel.mock.calls[0][0].split('?')[1]);
    expect(Object.fromEntries(sent)).toEqual({ dateFrom: '2026-12-01', dateTo: '2026-12-15' });

    fireEvent.click(screen.getByRole('button', { name: 'Clear dates' }));
    await waitFor(() => expect(last().has('dateFrom')).toBe(false));
  });
});
