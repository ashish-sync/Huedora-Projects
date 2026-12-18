import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const payment = (extra) => ({ _id: extra.transactionId, paidOn: '2026-12-05', kind: 'payment', imported: false, ...extra });
const LEDGER = vi.hoisted(() => ({ current: null }));
const access = vi.hoisted(() => ({ write: true }));
const calls = vi.hoisted(() => []);

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({ can: (p) => (p === 'finance:write' ? access.write : false), user: {} }),
}));
vi.mock('../../shared/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: vi.fn(async (path, opts) => {
    calls.push(path);
    if (opts?.method === 'POST') return { data: { payments: 2, amount: 1200, pans: 0 } };
    if (path.endsWith('/pending')) return { data: { payments: 2, amount: 1200, pans: 0 } };
    if (path.includes('/payee-totals')) {
      return { data: { financialYear: '2026-27', payees: [{ payeeName: 'Worker A', pan: 'ABCDE1234F', panMissing: false, total: 8400 }] } };
    }
    return { data: LEDGER.current };
  }),
  downloadExcel: vi.fn(),
}));

const { default: FinancePayeeLedgerPage } = await import('./FinancePayeeLedgerPage.jsx');
const { default: PayeePaidTotal } = await import('./PayeePaidTotal.jsx');

beforeEach(() => {
  access.write = true;
  calls.length = 0;
  LEDGER.current = {
    financialYear: '2026-27',
    years: ['2026-27', '2025-26'],
    payees: [
      {
        key: '0', payeeName: 'No Pan Person', otherNames: [], pan: '', panMissing: true, panInvalid: false, total: 650,
        byType: { camp: 0, vendor_bill: 0, reimbursement: 650 }, lastPaidOn: '2026-12-05',
        payments: [payment({ amount: 650, sourceType: 'reimbursement', sourceLabel: 'Reimbursement', transactionId: 'R-1' })],
      },
      {
        key: '1', payeeName: 'Worker A', otherNames: ['A Traders'], pan: 'ABCDE1234F', panMissing: false, panInvalid: false, total: 3000,
        byType: { camp: 1000, vendor_bill: 2000, reimbursement: 0 }, lastPaidOn: '2026-12-05',
        payments: [
          payment({ amount: 2000, sourceType: 'vendor_bill', sourceLabel: 'Vendor Bill', transactionId: 'V-1', sourceRef: 'B-7' }),
          payment({ amount: 1000, sourceType: 'camp', sourceLabel: 'Camp', transactionId: 'UTR-1', sourceRef: 'C-1', imported: true }),
        ],
      },
    ],
  };
});
afterEach(cleanup);

const mount = (node) => render(<MemoryRouter>{node}</MemoryRouter>);

describe('Payee ledger', () => {
  it('finds a PAN, shows its total and every payment', async () => {
    mount(<FinancePayeeLedgerPage />);
    await screen.findByText('Worker A');
    expect(screen.getByText('PAN missing')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search payee ledger'), { target: { value: 'abcde 1234f' } });
    expect(screen.queryByText('No Pan Person')).toBeNull();
    const row = screen.getByText('Worker A', { exact: false }).closest('tr');
    expect(row.textContent).toContain('₹3,000.00');
    fireEvent.click(screen.getByRole('button', { name: 'Show payments to Worker A' }));
    expect(screen.getByText('UTR-1')).toBeTruthy();
    expect(screen.getByText('V-1')).toBeTruthy();
    expect(screen.getByText('Imported')).toBeTruthy();
    // The PAN is searched on the page and never sent in a web address.
    expect(calls.some((path) => /abcde/i.test(path))).toBe(false);
  });

  it('draws long ledgers in steps while totals cover everyone', async () => {
    const [, base] = LEDGER.current.payees;
    LEDGER.current.payees = Array.from({ length: 150 }, (_, i) => ({ ...base, key: String(i), payeeName: `Payee ${i}`, otherNames: [] }));
    mount(<FinancePayeeLedgerPage />);
    await screen.findByText('Payee 0');
    expect(screen.queryByText('Payee 120')).toBeNull();
    expect(screen.getByText('₹4,50,000.00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(screen.getByText('Payee 120')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('narrows the total to one payment type', async () => {
    mount(<FinancePayeeLedgerPage />);
    await screen.findByText('Worker A');
    fireEvent.change(screen.getByLabelText('Payment type'), { target: { value: 'camp' } });
    expect(screen.queryByText('No Pan Person')).toBeNull();
    const cells = [...screen.getByText('ABCDE1234F').closest('tr').children].map((td) => td.textContent);
    expect(cells.slice(3, 7)).toEqual(['₹1,000.00', '—', '—', '₹1,000.00']);
  });

  it('offers to add past payments only to people who can edit', async () => {
    mount(<FinancePayeeLedgerPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add to ledger' }));
    await waitFor(() => expect(screen.getByText(/Added 2 payments/)).toBeTruthy());
    cleanup();
    access.write = false;
    mount(<FinancePayeeLedgerPage />);
    expect(await screen.findByText(/2 past payments .* not in the ledger yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to ledger' })).toBeNull();
  });

  it('shows the yearly total for the selected payee and warns when past payments are missing', async () => {
    mount(<PayeePaidTotal rows={[{ payeeContactId: 'c1', payeeSupplierId: 's9' }, { payeeContactId: 'c1' }, {}]} pastPaymentsPending />);
    expect(await screen.findByText('PAN ABCDE1234F')).toBeTruthy();
    expect(screen.getByText('₹8,400.00')).toBeTruthy();
    expect(calls).toEqual(['/finance/payment-ledger/payee-totals?contactIds=c1&supplierIds=']);
    expect(screen.getByRole('link', { name: 'Payee Ledger' }).getAttribute('href')).toBe('/finance-one/payee-ledger');
  });
});
