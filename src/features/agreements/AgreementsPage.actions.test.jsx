import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../shared/api.js', () => ({ api, downloadExcel: vi.fn() }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, canDelete: () => true }) }));

import AgreementsPage from './AgreementsPage.jsx';

const doc = (status) => ({ _id: status, title: status, agreementNumber: status, status, partyEmail: 'a@demo.invalid', signers: [] });

afterEach(cleanup);

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (path) =>
    path.startsWith('/agreements?') ? { data: ['DRAFT', 'COMPLETED', 'ACTIVE', 'TERMINATED'].map(doc), meta: { total: 4, pages: 1 } } : { data: {} },
  );
});

const openMenu = async (status) => {
  render(<MemoryRouter><AgreementsPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: `Actions: ${status}` }));
  return screen.getAllByRole('menuitem').map((item) => `${item.textContent}${item.disabled ? ' (off)' : ''}`);
};

test.each([
  ['DRAFT', 'Activate (off)'],
  ['COMPLETED', 'Activate'],
  ['ACTIVE', 'Terminate'],
  ['TERMINATED', 'Activate (off)'],
])('a %s document offers Email, Delete and %s', async (status, step) => {
  expect(await openMenu(status)).toEqual(['Email', 'Delete', step]);
});

test.each([
  ['COMPLETED', 'Activate', 'activate'],
  ['ACTIVE', 'Terminate', 'terminate'],
])('%s: %s asks first, then runs', async (status, label, step) => {
  await openMenu(status);
  fireEvent.click(screen.getByRole('menuitem', { name: label }));
  const path = `/agreements/${status}/${step}`;
  expect(api.mock.calls.some(([p]) => p === path)).toBe(false);
  fireEvent.click(await screen.findByRole('button', { name: label }));
  await waitFor(() => expect(api).toHaveBeenCalledWith(path, { method: 'POST', body: {} }));
});
