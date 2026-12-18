import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ROWS = vi.hoisted(() => [
  {
    _id: 'p1', campId: 'CAMP-1', campDate: '2026-12-05', clientName: 'Demo Pharma', campaignName: 'ECG', campaignType: 'Cardio',
    payeeName: 'Agency B', totalPayout: 1500, financePaymentStatus: 'not_paid',
    expenseCategory: 'Healthcare Operations', expenseSubCategory: 'Camp Operations & Home Visits',
  },
  {
    _id: 'p2', campId: 'CAMP-2', clientName: 'Demo Pharma', campaignName: 'ECG', campaignType: '',
    payeeName: 'Worker A', totalPayout: 900, financePaymentStatus: 'not_paid',
  },
]);
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, user: {} }) }));
vi.mock('../../shared/api.js', async (importOriginal) => ({
  ...(await importOriginal()),
  api: vi.fn(async () => ({ data: ROWS })),
  downloadExcel: vi.fn(),
}));

const { default: FinanceCampPayoutsPage } = await import('./FinanceCampPayoutsPage.jsx');

afterEach(cleanup);

describe('Payout queue columns', () => {
  it('shows Division instead of the expense category columns', async () => {
    render(<MemoryRouter><FinanceCampPayoutsPage /></MemoryRouter>);
    const row = (await screen.findByText('CAMP-1')).closest('tr');
    const table = row.closest('table');

    const headers = [...table.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(headers).toEqual(['', 'Camp Date', 'Client', 'Method', 'Amount', 'Payee Name', 'Division', 'Camp ID']);
    const cells = (tr) => [...tr.children].slice(1).map((td) => td.textContent.replace(/\s/g, ' '));
    expect(cells(row)).toEqual(['05-12-2026', 'Demo Pharma', 'ECG', '₹1,500.00', 'Agency B', 'Cardio', 'CAMP-1']);
    expect(cells(screen.getByText('CAMP-2').closest('tr'))).toEqual(['—', 'Demo Pharma', 'ECG', '₹900.00', 'Worker A', '—', 'CAMP-2']);
    expect(within(table).queryByText(/Healthcare Operations|Camp Operations/)).toBeNull();

    // Starts ungrouped, with one grouping dropdown.
    const group = screen.getByRole('combobox', { name: 'Group by' });
    expect(group.value).toBe('');
    expect([...group.options].map((o) => o.textContent)).toEqual(['No Filter', 'Type', 'Client', 'Method', 'HCW Role', 'Payee', 'Division']);
    expect(screen.queryByRole('combobox', { name: 'Then by' })).toBeNull();
    expect(table.querySelector('.finance-payout-pivot-group-row')).toBeNull();
    fireEvent.change(group, { target: { value: 'client' } });

    // Group header row still spans the full table width.
    const groupCells = [...table.querySelector('.finance-payout-pivot-group-row').children];
    expect(groupCells.reduce((sum, td) => sum + td.colSpan, 0)).toBe(headers.length);
  });
});
