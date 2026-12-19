/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LogisticsInwardPage from './LogisticsInwardPage.jsx';
import LogisticsOutwardPage from './LogisticsOutwardPage.jsx';

const { apiMock, access } = vi.hoisted(() => ({ apiMock: vi.fn(), access: { write: true, del: true } }));
vi.mock('../../shared/api.js', async (original) => ({ ...(await original()), api: (...args) => apiMock(...args) }));
vi.mock('../../shared/auth.jsx', () => {
  const user = { _id: 'u1', fullName: 'Ops' };
  const value = {
    user,
    can: (p) => access.write && p === 'logistics:write',
    canDelete: () => access.del,
    isAdmin: () => false,
  };
  return { useAuth: () => value };
});

const ROWS = [
  { _id: 'r1', uniqueKey: 'TXN-1', entryType: 'Inward', qty: 1000, productName: 'Round Lancets', transactionDate: '2026-12-01' },
  { _id: 'r2', uniqueKey: 'TXN-2', entryType: 'Outward', qty: 100, productName: 'Round Lancets', transactionDate: '2026-12-02', dispatchStatus: 'Delivered' },
];

const PAGES = [
  ['goods receipts', LogisticsInwardPage, []],
  ['goods issues', LogisticsOutwardPage, ['Mark RTO', 'Track shipment']],
];

const renderPage = (Page) => render(<MemoryRouter><Page /></MemoryRouter>);

beforeEach(() => {
  access.write = true;
  access.del = true;
  apiMock.mockReset();
  apiMock.mockImplementation(async (path) => ({
    data: String(path).startsWith('/logistics/in-out') ? ROWS : [],
    meta: { total: ROWS.length },
  }));
});
afterEach(cleanup);

describe.each(PAGES)('%s row menu', (_name, Page, before) => {
  it('keeps Edit and Delete in the three-dot menu, not on the row', async () => {
    renderPage(Page);
    const trigger = await screen.findByRole('button', { name: 'Actions: TXN-1' });
    const row = within(trigger.closest('tr'));
    expect(row.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(row.queryByRole('button', { name: 'Delete' })).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual([...before, 'Edit', 'Delete']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(screen.queryByRole('menu')).toBeNull();
    // Still asks for a reason before anything is deleted
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(apiMock.mock.calls.some(([path]) => String(path).endsWith('/delete'))).toBe(false);
  });

  it('shows only what the user may do', async () => {
    access.del = false;
    const { unmount } = renderPage(Page);
    fireEvent.click(await screen.findByRole('button', { name: 'Actions: TXN-1' }));
    expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual([...before, 'Edit']);
    unmount();

    access.write = false;
    renderPage(Page);
    await screen.findAllByText('TXN-1');
    expect(screen.queryByRole('button', { name: 'Actions: TXN-1' })).toBeNull();
  });
});
