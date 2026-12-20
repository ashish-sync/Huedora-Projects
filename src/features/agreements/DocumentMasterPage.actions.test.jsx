import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({}));
vi.mock('../../shared/api.js', () => ({ api, apiFetch: vi.fn(async () => new Response('', { status: 503 })) }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('../../components/DocxNativePreview.jsx', () => ({ default: () => null }));

import DocumentMasterPage from './DocumentMasterPage.jsx';

const template = {
  _id: 't1', name: 'Lease A', documentType: 'LETTER', signingType: 'NON_SIGNING', originalFileName: 'lease.docx',
  defaultSenderSignatureId: 'old', defaultSenderSignature: { name: 'Retired Person' },
};

beforeEach(() => {
  auth.can = () => true;
  auth.canDelete = () => true;
  api.mockReset();
  api.mockImplementation(async (path) => ({ data: path.startsWith('/templates?') ? [template] : path.startsWith('/signatures') ? [] : template }));
});
afterEach(cleanup);

const openMenu = async () => {
  render(<MemoryRouter><DocumentMasterPage embedded /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Actions: Lease A' }));
  return screen.getAllByRole('menuitem').map((item) => item.textContent);
};

test('a template offers Edit to editors and Delete to a Super Admin', async () => {
  expect(await openMenu()).toEqual(['Edit', 'Delete']);
  cleanup();
  auth.canDelete = () => false;
  expect(await openMenu()).toEqual(['Edit']);
  cleanup();
  auth.can = () => false;
  auth.canDelete = () => true;
  expect(await openMenu()).toEqual(['Delete']);
});

test('Edit opens with the saved values and saves without a new Word file', async () => {
  await openMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
  const name = await screen.findByLabelText('Name of the template *');
  expect(name.value).toBe('Lease A');
  expect(screen.getByText(/Current file: lease.docx/)).toBeTruthy();
  expect(screen.getByText('Retired Person')).toBeTruthy();
  fireEvent.change(name, { target: { value: 'Lease B' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/templates/t1', expect.objectContaining({ method: 'PATCH' })));
  const { body } = api.mock.calls.find(([path]) => path === '/templates/t1')[1];
  expect(Object.fromEntries(body)).toEqual({ name: 'Lease B', documentType: 'LETTER', signingType: 'NON_SIGNING', defaultSenderSignatureId: 'old' });
});
