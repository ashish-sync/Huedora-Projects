import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ can: () => true }));
vi.mock('../../shared/api.js', () => ({ api, apiFetch: vi.fn(), downloadExcel: vi.fn(), apiUrl: (p) => p }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('../../shared/contactsApi.js', () => ({
  fetchDirectoryPeople: async () => [{ _id: 'c1', name: 'Asha Rao', contact: '9876500011', contactCategory: 'Healthcare Worker' }],
}));

import AssetsPage from './AssetsPage.jsx';

const asset = (extra = {}) => ({
  _id: 'a1', deviceNameSnapshot: 'BP Monitor', serialNumber: 'SN-1', assetType: 'Tylo Owned',
  productType: 'Medical Device', addedMonth: '01/2025', deviceValue: 100, agreementStatus: 'Not Initiated',
  custody: 'Individual', contactId: { _id: 'c1', name: 'Asha Rao', city: 'Pune' }, custodianName: 'Asha Rao',
  deviceMasterId: { _id: 'd1', productId: 'p1' }, ...extra,
});
let row;
let patchError;

beforeEach(() => {
  row = asset();
  patchError = null;
  api.mockReset();
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'PATCH') {
      if (patchError) throw patchError;
      return { data: row };
    }
    if (path.startsWith('/assets?')) return { data: [row], meta: { page: 1, limit: 25, total: 1, pages: 1 } };
    return { data: [] };
  });
});
afterEach(cleanup);

const openEdit = async () => {
  render(<MemoryRouter><AssetsPage embedded /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Actions: BP Monitor' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
  return screen.findByRole('dialog', { name: 'Edit asset' });
};
const chooseCustody = async (drawer, option) => {
  fireEvent.keyDown(within(drawer).getByLabelText(/^Asset Custody/), { key: 'ArrowDown' });
  // The page's own custody filter lists the same options, so pick from the open menu
  const options = await screen.findAllByRole('option', { name: option });
  fireEvent.click(options.find((el) => el.tagName !== 'OPTION'));
};
const saveChanges = (drawer) => fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));
const patchBody = () => api.mock.calls.find(([, options]) => options?.method === 'PATCH')?.[1].body;

test.each(['Tylo Office', 'Client / Rented'])('moving custody to %s tells the server to drop the old custodian', async (option) => {
  const drawer = await openEdit();
  await chooseCustody(drawer, option);
  saveChanges(drawer);
  await waitFor(() => expect(patchBody()).toMatchObject({ custody: option, contactId: null }));
});

test('saving without touching custody keeps the custodian', async () => {
  const drawer = await openEdit();
  saveChanges(drawer);
  await waitFor(() => expect(patchBody()).toMatchObject({ custody: 'Individual', contactId: 'c1' }));
});

test('a rejected save shows its reason inside the drawer, once', async () => {
  patchError = new Error('Serial number SN-1 already exists');
  const drawer = await openEdit();
  saveChanges(drawer);
  expect((await within(drawer).findByRole('alert')).textContent).toBe('Serial number SN-1 already exists');
  expect(screen.getAllByText('Serial number SN-1 already exists')).toHaveLength(1);
});

test('a problem found before saving also shows inside the drawer', async () => {
  row = asset({ deviceValue: null });
  const drawer = await openEdit();
  fireEvent.submit(drawer.querySelector('form'));
  expect((await within(drawer).findByRole('alert')).textContent).toMatch(/Purchase Amount is required/);
  expect(patchBody()).toBeUndefined();
});

test('the save confirmation still shows on the page after the drawer closes', async () => {
  const drawer = await openEdit();
  saveChanges(drawer);
  expect(await screen.findByText('Asset updated.')).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});
