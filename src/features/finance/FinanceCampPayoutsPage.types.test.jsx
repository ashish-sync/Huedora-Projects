import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ROWS = vi.hoisted(() => [
  { _id: 'c1', payoutType: 'camp', payoutTypeLabel: 'Camp', campId: 'CAMP-1', payeeName: 'Worker A', totalPayout: 1000, balance: 1000, financePaymentStatus: 'not_paid', canPay: true },
  { _id: 'b1', payoutType: 'vendor_bill', payoutTypeLabel: 'Vendor Bill', campId: 'B-7', payeeName: 'A Traders', totalPayout: 2000, paidAmount: 500, balance: 1500, transactionId: 'OLD', financePaymentStatus: 'under_review', canPay: true, updatedAt: 'T1' },
  { _id: 'b2', payoutType: 'vendor_bill', payoutTypeLabel: 'Vendor Bill', campId: 'B-8', payeeName: 'B Traders', totalPayout: 900, balance: 900, financePaymentStatus: 'not_paid', canPay: false, payBlockedReason: 'Someone else must pay it.' },
  { _id: 'r1', payoutType: 'reimbursement', payoutTypeLabel: 'Reimbursement', campId: 'F-3', payeeName: 'Office Staff', totalPayout: 700, balance: 700, financePaymentStatus: 'not_paid', canPay: true },
]);
const posts = vi.hoisted(() => []);
const gets = vi.hoisted(() => []);

vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, user: {} }) }));
vi.mock('../../shared/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: vi.fn(async (path, opts) => {
    if (opts?.method) posts.push([opts.method, path, opts.body]);
    else gets.push(path);
    const type = /type=(\w+)/.exec(path)?.[1];
    return { data: path.includes('payout-queue') ? ROWS.filter((row) => !type || row.payoutType === type) : {} };
  }),
  downloadExcel: vi.fn(),
}));

const { default: FinanceCampPayoutsPage } = await import('./FinanceCampPayoutsPage.jsx');

beforeEach(() => {
  posts.length = 0;
  gets.length = 0;
});
afterEach(cleanup);

async function open(ref) {
  render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
  const row = (await screen.findByText(ref)).closest('tr');
  fireEvent.click(row.querySelector('.finance-payout-amount-btn'));
  return row;
}
const pay = () => {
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
    const headings = () => [...document.querySelectorAll('.finance-payout-pivot-table thead th')].slice(1).map((th) => th.textContent);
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
