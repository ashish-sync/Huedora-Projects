import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: null, login: vi.fn(), logout: vi.fn() }));
vi.mock('../../../shared/api.js', () => ({ api: vi.fn() }));
vi.mock('../../../shared/auth.jsx', () => ({ useAuth: () => auth }));

const { api } = await import('../../../shared/api.js');
const { default: LampLoginPage } = await import('./LampLoginPage.jsx');

const open = (hash = '') => {
  window.history.replaceState(null, '', `/login${hash}`);
  return render(<MemoryRouter><LampLoginPage /></MemoryRouter>);
};
const fill = async (user, first, second = first) => {
  await user.type(screen.getByLabelText('New password'), first);
  await user.type(screen.getByLabelText('Confirm new password'), second);
  await user.click(screen.getByRole('button', { name: 'Save new password' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  api.mockResolvedValue({ data: { ok: true } });
});
afterEach(cleanup);

describe('forgotten password', () => {
  it('asks only for the email and never says whether the account exists', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'Forgot Password?' }));
    await user.type(screen.getByLabelText('Email'), 'priya@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(api).toHaveBeenCalledWith('/auth/forgot-password', { method: 'POST', body: { email: 'priya@example.com' } });
    expect(await screen.findByText(/^If priya@example.com has an account/)).toBeTruthy();
  });

  it('opens an emailed link, hides it from the address bar and saves the new password', async () => {
    const user = userEvent.setup();
    open('#reset=abc.def-1.x_y');
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeTruthy();
    expect(window.location.hash).toBe('');
    await fill(user, 'new-password-456');
    expect(api).toHaveBeenCalledWith('/auth/reset-password/link', {
      method: 'POST',
      body: { token: 'abc.def-1.x_y', newPassword: 'new-password-456' },
    });
    expect(await screen.findByText('Password changed. Sign in with your new password.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  });

  it('catches mistakes before sending, and offers a new link when the old one is used up', async () => {
    const user = userEvent.setup();
    open('#reset=abc');
    await fill(user, 'new-password-456', 'different-password');
    expect(screen.getByRole('alert').textContent).toMatch(/do not match/);
    expect(api).not.toHaveBeenCalled();

    api.mockRejectedValue(new Error('This link has expired or was already used. Ask for a new one.'));
    await user.clear(screen.getByLabelText('Confirm new password'));
    await user.type(screen.getByLabelText('Confirm new password'), 'new-password-456');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(/already used/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Ask for a new link' }));
    expect(screen.getByRole('heading', { name: 'Forgot your password?' })).toBeTruthy();
  });

  it('opens a link pasted into a tab that already shows the sign-in page', async () => {
    open();
    window.location.hash = '#reset=abc';
    expect(await screen.findByRole('heading', { name: 'Choose a new password' })).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('works for someone who is still signed in, and signs them out', async () => {
    const user = userEvent.setup();
    auth.user = { id: 'u1' };
    auth.logout.mockImplementation(async () => { auth.user = null; });
    open('#reset=abc');
    await fill(user, 'new-password-456');
    await waitFor(() => expect(auth.logout).toHaveBeenCalled());
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  });
});
