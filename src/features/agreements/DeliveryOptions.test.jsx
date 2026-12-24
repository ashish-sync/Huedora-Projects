import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../shared/api.js', () => ({ api, apiFetch: vi.fn(), downloadExcel: vi.fn() }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true, canDelete: () => true }) }));

import AgreementCreatePage from './AgreementCreatePage.jsx';
import AgreementsPage from './AgreementsPage.jsx';
import { deliveryResult } from './DeliveryOptions.jsx';

const people = [
  { _id: 'a', name: 'Asha', contact: '9833300000', email: 'asha@example.test' },
  { _id: 'r', name: 'Ravi', contact: '9822200000', rowType: 'worker', serviceProviderName: 'Kumar' },
];
const sent = { _id: 'd1', title: 'Cert', agreementNumber: 'CRT-1', status: 'SENT', partyName: 'Ravi', partyMobile: '9822200000', signers: [] };

afterEach(cleanup);
beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (path) => {
    if (path.startsWith('/contacts')) return { data: people };
    if (path.startsWith('/agreements?')) return { data: [sent], meta: { total: 1, pages: 1 } };
    if (path.endsWith('/whatsapp')) return { data: { whatsappDelivery: { ok: true, to: '+91 98222 00000' } } };
    return { data: [] };
  });
});

test('a new document offers Email and WhatsApp, preset to what the person has, and no SMS', async () => {
  render(<MemoryRouter><AgreementCreatePage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Asha/ }));
  const box = (name) => screen.getByRole('checkbox', { name });
  expect([box(/^Email/).checked, box(/^WhatsApp/).checked]).toEqual([true, false]);
  fireEvent.click(box(/^Email/));
  expect(box(/^Email/).checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Ravi/ }));
  expect([box(/^Email/).disabled, box(/^WhatsApp/).checked]).toEqual([true, true]);
  expect(screen.queryByText(/SMS/)).toBeNull();
});

test('a document waiting for the receiver can be sent on WhatsApp from the list, after asking', async () => {
  render(<MemoryRouter><AgreementsPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Actions: Cert' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'WhatsApp' }));
  expect(api.mock.calls.some(([p]) => p.endsWith('/whatsapp'))).toBe(false);
  fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
  await waitFor(() => expect(screen.getByText(/on WhatsApp to \+91 98222 00000/)).toBeTruthy());
});

test('the result says what went out and what did not', () => {
  expect(deliveryResult({ emailDelivery: { ok: true, to: 'a@x.test' }, whatsappDelivery: { ok: true, to: '98' } }).ok)
    .toBe('Document emailed to a@x.test and sent on WhatsApp to 98.');
  expect(deliveryResult({ whatsappDelivery: { ok: false, message: 'sending is off' } }).problem).toMatch(/sending is off/);
  expect(deliveryResult({}).ok).toMatch(/Copy Link/);
});
