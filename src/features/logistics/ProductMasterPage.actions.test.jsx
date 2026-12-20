import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ can: () => true, canDelete: () => true }));
vi.mock('../../shared/api.js', () => ({ api }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('../../components/masters/MasterExcelToolbar.jsx', () => ({ default: () => null }));
vi.mock('../../components/products/ProductImagesPanel.jsx', () => ({ default: () => null }));

import ProductMasterPage from './ProductMasterPage.jsx';

beforeEach(() => {
  auth.canDelete = () => true;
  api.mockReset();
  api.mockImplementation(async () => ({ data: [{ _id: 'p1', name: 'Demo Case', code: 'ACC-1', productType: 'Accessory', isActive: true }], meta: { total: 1, pages: 1 } }));
});
afterEach(cleanup);

const openMenu = async () => {
  render(<MemoryRouter><ProductMasterPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Actions: Demo Case' }));
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
};

test('a product offers Edit and Delete in its menu; Delete is for a Super Admin', async () => {
  expect(await openMenu()).toEqual(['Edit', 'Delete']);
  cleanup();
  auth.canDelete = () => false;
  expect(await openMenu()).toEqual(['Edit']);
});

test('Delete asks for a remark, then deletes that product', async () => {
  await openMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  const confirm = await screen.findByRole('button', { name: 'Delete product' });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByPlaceholderText('Why is this being deleted?'), { target: { value: 'Added twice' } });
  fireEvent.click(confirm);
  await waitFor(() => expect(api).toHaveBeenCalledWith('/logistics/products/p1', { method: 'DELETE', body: { deletionReason: 'Added twice' } }));
});
