import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ can: () => true, canDelete: () => true }));
vi.mock('../../shared/api.js', () => ({ api, apiFetch: vi.fn(), apiUrl: (p) => p }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('../notifications/WatchFollowButton.jsx', () => ({ default: () => null }));

import VerificationsPage from './VerificationsPage.jsx';

const round = { verifiedOn: '2026-12-05T08:00:00Z', physical: 'PASS', functionality: 'CHECKED' };
const row = (name, done, holder = { name: 'Asha' }) => ({
  asset: { _id: name, deviceNameSnapshot: name, serialNumber: name },
  holder,
  record: { _id: `rec-${name}`, zone: 'West', round1: done > 0 ? round : {}, round2: done > 1 ? round : {} },
  condition: { condition: 'CAUTION', round1Done: done > 0, round2Done: done > 1, nextRound: done > 1 ? null : done + 1 },
});

beforeEach(() => {
  auth.canDelete = () => true;
  api.mockReset();
  api.mockImplementation(async (path) => {
    if (path.includes('/board')) return { data: { rows: [row('New', 0), row('NoHolder', 0, null), row('Half', 1), row('Full', 2)], counts: {} } };
    if (path.includes('/activity')) {
      return { data: [
        { _id: 'a', action: 'CALL_ATTEMPT', round: 1, message: 'No response', at: round.verifiedOn },
        { _id: 'b', action: 'MANUAL_VERIFY', round: 1, message: 'Round 1 completed', at: round.verifiedOn },
      ] };
    }
    return { data: {} };
  });
});
afterEach(cleanup);

const openMenu = async (name) => {
  render(<MemoryRouter><VerificationsPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: `Actions: ${name}` }));
  return screen.getAllByRole('menuitem').map((item) => `${item.textContent}${item.disabled ? ' (off)' : ''}`);
};
const pick = (name) => fireEvent.click(screen.getByRole('menuitem', { name }));

test.each([
  ['New', ['Verify Manually', 'Verify via Link', 'Call Logs', 'Edit (off)', 'Delete (off)']],
  ['NoHolder', ['Verify Manually', 'Verify via Link (off)', 'Call Logs', 'Edit (off)', 'Delete (off)']],
  ['Half', ['Verify Manually', 'Verify via Link', 'Call Logs', 'Edit', 'Delete']],
  ['Full', ['Verify Manually (off)', 'Verify via Link (off)', 'Call Logs', 'Edit', 'Delete']],
])('%s offers the five actions', async (name, expected) => {
  expect(await openMenu(name)).toEqual(expected);
});

test('only a Super Admin sees Delete', async () => {
  auth.canDelete = () => false;
  expect(await openMenu('Half')).not.toContain('Delete');
});

test('Call Logs lists calls only', async () => {
  await openMenu('Half');
  pick('Call Logs');
  expect(await screen.findByText('No response', { selector: 'span.muted' })).toBeTruthy();
  expect(screen.queryByText('Round 1 completed')).toBeNull();
});

test('Edit saves details and condition only', async () => {
  await openMenu('Half');
  pick('Edit');
  fireEvent.change(await screen.findByLabelText('Zone / area'), { target: { value: 'East' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/verifications/records/rec-Half', {
    method: 'PATCH',
    body: { custodianName: '', custodianContact: '', currentLocation: '', zone: 'East', callRemark: '', round1: { physical: 'PASS', functionality: 'CHECKED' } },
  }));
});

test('Delete needs a remark and removes the latest round by default', async () => {
  await openMenu('Full');
  pick('Delete');
  const confirm = await screen.findByRole('button', { name: 'Delete verification' });
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByPlaceholderText('Why is this being deleted?'), { target: { value: 'Wrong device' } });
  fireEvent.click(confirm);
  await waitFor(() => expect(api).toHaveBeenCalledWith('/verifications/records/rec-Full/delete', {
    method: 'POST',
    body: { deletionReason: 'Wrong device', scope: 'latest' },
  }));
});
