import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ can: () => true }));
vi.mock('../../shared/api.js', () => ({ api, apiFetch: vi.fn(), downloadExcel: vi.fn(), apiUrl: (p) => p }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('../../shared/contactsApi.js', () => ({ fetchDirectoryPeople: async () => [] }));

import AssetsPage from './AssetsPage.jsx';

let row;
let bookings;

beforeEach(() => {
  bookings = [];
  row = {
    _id: 'a1', deviceNameSnapshot: 'BP Monitor', serialNumber: 'SN-1', assetType: 'Tylo Owned',
    productType: 'Medical Device', addedMonth: '01/2025', deviceValue: 100, agreementStatus: 'Not Initiated',
    custody: 'Tylo Office', deviceMasterId: { _id: 'd1', productId: 'p1' },
  };
  api.mockReset();
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'PATCH') return { data: row };
    if (path.startsWith('/assets?')) return { data: [row], meta: { page: 1, limit: 25, total: 1, pages: 1 } };
    if (path.includes('/repair-bookings')) return { data: bookings };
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
const chooseStatus = async (drawer, option) => {
  fireEvent.keyDown(within(drawer).getByLabelText(/^Asset Status/), { key: 'ArrowDown' });
  const options = await screen.findAllByRole('option', { name: option });
  fireEvent.click(options.find((el) => el.tagName !== 'OPTION'));
};
const save = (drawer) => fireEvent.submit(within(drawer).getByRole('button', { name: 'Save changes' }).closest('form'));
const patchBody = () => api.mock.calls.find(([, options]) => options?.method === 'PATCH')?.[1].body;

test('Under Repairs asks for a return date, warns about bookings, and sends the date', async () => {
  bookings = [{ id: 'b1', campDate: '2099-01-03', startTime: '10:00', endTime: '12:00', clientName: 'Demo Pharma', city: 'Pune' }];
  const drawer = await openEdit();
  expect(within(drawer).queryByLabelText('Expected return date *')).toBeNull();
  await chooseStatus(drawer, 'Under Repairs');
  save(drawer);
  expect(await screen.findByText('Enter the expected return date for the repair.')).toBeTruthy();
  expect(patchBody()).toBeUndefined();

  const input = within(drawer).getByLabelText('Expected return date *');
  fireEvent.change(input, { target: { value: '05-01-2099' } });
  fireEvent.blur(input);
  expect(await within(drawer).findByText('1 booking needs another machine')).toBeTruthy();
  expect(within(drawer).getByText(/Demo Pharma/)).toBeTruthy();
  save(drawer);
  await waitFor(() => expect(patchBody()).toMatchObject({ agreementStatus: 'Under Repairs', repairExpectedReturn: '2099-01-05' }));
});

test('a repaired asset gets its earlier status back with one click', async () => {
  Object.assign(row, { agreementStatus: 'Under Repairs', repairExpectedReturn: '2099-01-05', repairFromAgreementStatus: 'Tylo Office' });
  const drawer = await openEdit();
  expect(screen.getByText('Back by 05-01-2099')).toBeTruthy();
  fireEvent.click(within(drawer).getByRole('button', { name: 'Repaired: set back to Tylo Office' }));
  save(drawer);
  await waitFor(() => expect(patchBody()).toMatchObject({ agreementStatus: 'Tylo Office' }));
  expect(patchBody()).not.toHaveProperty('repairExpectedReturn');
});

test('an asset with an open repair request is sent to Request One', async () => {
  Object.assign(row, { agreementStatus: 'Under Repairs', repairExpectedReturn: '2099-01-05', repairRequestId: 'r1' });
  const drawer = await openEdit();
  expect(within(drawer).getByText(/use Mark repaired in Request One/)).toBeTruthy();
  expect(within(drawer).queryByRole('button', { name: /^Repaired/ })).toBeNull();
});
