import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PicklistApprovalsPage from './PicklistApprovalsPage.jsx';
import { api } from '../../shared/api.js';

vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ can: () => true }) }));
vi.mock('../../shared/api.js', () => ({
  api: vi.fn(async (path) =>
    path.startsWith('/picklists/suggestions?')
      ? { data: [{ _id: 'k1', picklistKey: 'profession', value: 'Optometrist', status: 'PENDING' }], meta: { total: 1, pages: 1 } }
      : { data: [] }
  ),
}));

it('asks for a reason before rejecting a suggestion, and sends it', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<PicklistApprovalsPage embedded />);
  await user.click(await screen.findByRole('button', { name: 'Actions: Optometrist' }));
  await user.click(screen.getByRole('menuitem', { name: 'Reject' }));
  await user.type(screen.getByLabelText(/Reason/), 'Duplicate');
  await user.click(screen.getByRole('button', { name: 'Reject' }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith('/picklists/suggestions/k1/reject', { method: 'POST', body: { reason: 'Duplicate' } })
  );
  // The page reloads the list after a reject: let that finish, then unmount, so no update lands after the test.
  expect(await screen.findByText('Suggestion rejected.')).toBeTruthy();
  await waitFor(() =>
    expect(api.mock.calls.filter(([path]) => path.startsWith('/picklists/suggestions?'))).toHaveLength(2)
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' }).disabled).toBe(false));
  unmount();
});
