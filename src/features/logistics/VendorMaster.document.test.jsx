import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const openUploadView = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('../../shared/api.js', () => ({ api }));
vi.mock('../../shared/uploadViewUrl.js', () => ({ openUploadView }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, canDelete: () => true, isSuperAdmin: () => true, user: {} }) }));
vi.mock('../../components/masters/MasterExcelToolbar.jsx', () => ({ default: () => null }));

import LogisticsMasterPage from './LogisticsMasterPage.jsx';

const longName = 'gst number_merged_merged_merged.pdf';
beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (path) => ({
    data: path.startsWith('/logistics/vendors')
      ? [
          { _id: 'v1', name: 'Vendor A', supplyCategory: 'Medical Devices', document: { name: longName, url: '/uploads/logistics/vendors/a.pdf' } },
          { _id: 'v2', name: 'Vendor B', supplyCategory: 'Medical Devices' },
        ]
      : [],
    meta: { total: 2, pages: 1 },
  }));
});
afterEach(cleanup);

const open = () =>
  render(<MemoryRouter initialEntries={['/master-one?scope=movement&entity=vendors']}><LogisticsMasterPage initialEntity="vendors" /></MemoryRouter>);

test('the Document column has a View button, not the file name', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'View document: Vendor A' }));
  expect(openUploadView).toHaveBeenCalledWith('/uploads/logistics/vendors/a.pdf');
  expect(screen.getByRole('columnheader', { name: 'Document' })).toBeTruthy();
  expect(screen.queryByText(longName)).toBeNull();
  expect(screen.queryByRole('button', { name: 'View document: Vendor B' })).toBeNull();
});

test('a vendor file can be an image', async () => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Actions: Vendor A' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
  const input = await waitFor(() => document.getElementById('lm-vendor-file') || Promise.reject(new Error('not open')));
  expect(input.accept).toContain('image/*');
  const image = new File(['x'], 'pan.jpg', { type: 'image/jpeg' });
  fireEvent.change(input, { target: { files: [image] } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/logistics/vendors/v1/document', expect.objectContaining({ method: 'POST' })));
  expect(api.mock.calls.find(([path]) => path.endsWith('/document'))[1].body.get('file').name).toBe('pan.jpg');
});
