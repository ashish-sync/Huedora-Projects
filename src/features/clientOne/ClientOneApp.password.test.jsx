import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import ClientOneApp from './ClientOneApp.jsx';
import { clientOneApi } from './clientOneApi.js';

beforeEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function signIn(member) {
  const user = userEvent.setup();
  vi.spyOn(clientOneApi, 'login').mockResolvedValue({
    token: 't1',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    client: { name: 'Acme', member },
    member,
    features: {},
  });
  render(
    <MemoryRouter initialEntries={['/client-one']}>
      <Routes><Route path="/client-one" element={<ClientOneApp />} /></Routes>
    </MemoryRouter>,
  );
  await user.type(screen.getByLabelText(/Mobile or email/i), '9876500001');
  await user.type(screen.getByLabelText(/^PIN/i), '123456');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  return user;
}

it('someone who signed in with their PIN sets a first password without being asked for an old one', async () => {
  const change = vi.spyOn(clientOneApi, 'changePassword').mockRejectedValue(new Error('Please choose a different one.'));
  const user = await signIn({ id: 'm1', mustChangePassword: true, hasPassword: false });
  expect(await screen.findByRole('heading', { name: 'Set your password' })).toBeTruthy();
  expect(screen.queryByLabelText(/Current password/i)).toBeNull();
  await user.type(screen.getByLabelText(/^New password/i), 'my-own-pass');
  await user.type(screen.getByLabelText(/^Confirm new password/i), 'my-own-pass');
  await user.click(screen.getByRole('button', { name: 'Save password' }));
  await waitFor(() => expect(change).toHaveBeenCalledWith({ currentPassword: undefined, newPassword: 'my-own-pass' }));
  expect(await screen.findByText('Please choose a different one.')).toBeTruthy();
});

it('someone who already has a password must still enter it', async () => {
  await signIn({ id: 'm1', mustChangePassword: true, hasPassword: true });
  expect(await screen.findByLabelText(/Current password/i)).toBeTruthy();
});
