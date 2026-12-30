/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LogisticsOutwardPage from './LogisticsOutwardPage.jsx';

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }));
vi.mock('../../shared/api.js', async (original) => ({ ...(await original()), api: (...args) => apiMock(...args) }));
vi.mock('../../shared/auth.jsx', () => {
  const value = { user: { _id: 'u1', fullName: 'Ops' }, can: () => true, canDelete: () => true, isAdmin: () => true };
  return { useAuth: () => value };
});

const PRODUCTS = ['Safety Lancets', 'Alcohol Swab', 'RBS Strip'].map((name, i) => ({
  _id: `p${i}`, name, productType: 'Consumable', trackingKind: 'Batch', expiryApplicable: true,
}));
const REQUEST = {
  _id: 'req1', requestNumber: 'G26-12-015', status: 'APPROVED', logisticsKind: 'Fresh Dispatch', transportMode: 'Courier',
  toContactId: 'c1', toName: 'Rajit', toNumber: '9000000000', toAddress: 'Puri', toPinCode: '752001', toCity: 'Puri', toState: 'Odisha',
  fulfilledLineIds: ['l0'],
  logisticsProducts: PRODUCTS.map((p, i) => ({ lineId: `l${i}`, productId: p._id, productName: p.name, productType: 'Consumable', qty: 50 })),
};
const POD = {
  _id: 't1', uniqueKey: 'TXN-1', dispatchStatus: 'POD Booked', awbNumber: 'AWB9', podBookedAt: '2026-12-29T05:00:00Z', productName: 'Alcohol Swab',
  packageItems: [{ _id: 't1', productName: 'Alcohol Swab', qty: 50 }, { _id: 't2', productName: 'RBS Strip', qty: 50 }],
};

beforeEach(() => {
  apiMock.mockReset();
  apiMock.mockImplementation(async (path) => {
    const url = String(path);
    if (url === '/logistics/meta') return { data: { products: PRODUCTS, warehouses: [{ _id: 'w1', name: 'Mumbai' }], uoms: [] } };
    if (url.startsWith('/asset-requests?')) return { data: [REQUEST] };
    if (url.startsWith('/logistics/inventory/lots')) return { data: [{ batchNumber: `B-${new URLSearchParams(url.split('?')[1]).get('productId')}`, expiryDate: '2028-01-31', quantity: 100 }] };
    if (url.startsWith('/logistics/in-out/pods')) return { data: [POD], meta: { total: 1 } };
    if (url === '/logistics/in-out/package') return { data: [], fulfillment: { allProductLinesFulfilled: true } };
    return { data: [], meta: { total: 0 } };
  });
});
afterEach(cleanup);

it('packs every remaining product in one form and books one POD', async () => {
  render(<MemoryRouter><LogisticsOutwardPage /></MemoryRouter>);
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith('/logistics/meta'));
  fireEvent.click(screen.getByRole('tab', { name: /request/i }));
  const buttons = await screen.findAllByRole('button', { name: 'Prepare package' });
  expect(buttons).toHaveLength(1);
  // The prepared product is ticked off; the others are not
  expect([...document.querySelectorAll('.goods-requests__items li')].map((li) => li.className)).toEqual(['is-packed', '', '']);
  expect(screen.getByText('1 of 3 products prepared')).toBeTruthy();
  expect(screen.getByText('Approved')).toBeTruthy();
  fireEvent.click(buttons[0]);

  const items = document.querySelectorAll('.logistics-package-item');
  expect([...items].map((el) => el.querySelector('legend').textContent)).toEqual(['1. Alcohol Swab · Consumable', '2. RBS Strip · Consumable']);

  for (const [i, el] of [...items].entries()) {
    await waitFor(() => expect(within(el).getByLabelText('Batch number').querySelectorAll('option').length || 2).toBeGreaterThan(1));
    const select = el.querySelectorAll('select')[1] || within(el).getByLabelText('Batch number');
    await waitFor(() => expect(select.textContent).toContain(`B-p${i + 1}`));
    fireEvent.change(select, { target: { value: `B-p${i + 1}` } });
  }
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type('Length cm', '20');
  type('Width cm', '20');
  type('Height cm', '10');
  fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '2' } });
  fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '500' } });
  // Kind, mode and the parcel sit together as 4 x 2; the AWB is not asked here
  const shared = document.querySelector('#prep-goods + .logistics-prepare-grid');
  expect(shared.querySelectorAll(':scope > .field')).toHaveLength(8);
  expect(screen.queryByText(/AWB number/)).toBeNull();
  fireEvent.submit(document.querySelector('form.logistics-form'));

  await screen.findByText(/one POD booked.*click Issue on the request in Request One/);
  expect(apiMock.mock.calls.some(([path]) => String(path).endsWith('/complete'))).toBe(false);
  const sent = apiMock.mock.calls.filter(([path, opts]) => opts?.method === 'POST' && String(path).startsWith('/logistics'));
  expect(sent).toHaveLength(1);
  const [path, { body }] = sent[0];
  expect(path).toBe('/logistics/in-out/package');
  expect(body).toMatchObject({ assetRequestId: 'req1', deliveryMode: 'Courier', recipientName: 'Rajit' });
  expect(body).not.toHaveProperty('awbNumber');
  expect(body.items.map((x) => [x.assetRequestLineId, x.batchNumber, x.expiryDate, x.qty])).toEqual([
    ['l1', 'B-p1', '2028-01-31', 50], ['l2', 'B-p2', '2028-01-31', 50],
  ]);

  // The POD list shows the package once, with both products
  const row = (await screen.findByText('AWB9')).closest('tr');
  expect(row.textContent).toContain('Alcohol Swab');
  expect(row.textContent).toContain('RBS Strip');
});

const withRequest = (request, packageResult = { allProductLinesFulfilled: true }) => {
  const base = apiMock.getMockImplementation();
  apiMock.mockImplementation(async (path, ...rest) => {
    const url = String(path);
    if (url.startsWith('/asset-requests?')) return { data: [request] };
    if (url.startsWith('/logistics/inventory/lots')) return { data: [] };
    if (url === '/logistics/in-out/package') return { data: [], fulfillment: packageResult };
    return base(path, ...rest);
  });
};
const openRequest = async () => {
  render(<MemoryRouter><LogisticsOutwardPage /></MemoryRouter>);
  await waitFor(() => expect(apiMock).toHaveBeenCalledWith('/logistics/meta'));
  fireEvent.click(screen.getByRole('tab', { name: /request/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Prepare package' }));
};

it('a recall takes the batch from the pack, even when none of it is in stock', async () => {
  withRequest({
    ...REQUEST, logisticsKind: 'Recall / Pickup', transportMode: 'Hand Delivery', fulfilledLineIds: [],
    fromContactId: 'c1', fromName: 'Rajit', fromAddress: 'Puri', logisticsProducts: REQUEST.logisticsProducts.slice(0, 1),
  });
  await openRequest();
  const batch = screen.getByLabelText('Batch number');
  expect(batch.tagName).toBe('INPUT');
  fireEvent.change(batch, { target: { value: 'B-OUT' } });
  expect(screen.getByLabelText('Batch number').value).toBe('B-OUT');
  expect(screen.getByLabelText('Expiry date').tagName).toBe('INPUT');
});

it('products that were all out of stock can be prepared later', async () => {
  withRequest({
    ...REQUEST, fulfilledLineIds: ['l0', 'l1', 'l2'],
    logisticsProducts: REQUEST.logisticsProducts.map((line) => ({ ...line, packageStatus: 'No stock', fulfillmentStatus: 'FULFILLED' })),
  }, { allProductLinesFulfilled: true, nothingPacked: true });
  await openRequest();
  expect(document.querySelectorAll('.logistics-package-item')).toHaveLength(3);
  for (const select of screen.getAllByLabelText('Package status')) fireEvent.change(select, { target: { value: 'No stock' } });
  fireEvent.submit(document.querySelector('.logistics-package-item').closest('form'));
  expect(await screen.findByText(/request stays open/)).toBeTruthy();
  expect(apiMock.mock.calls.some(([url]) => String(url).endsWith('/complete'))).toBe(false);
});
