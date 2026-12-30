import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: null, login: vi.fn(), logout: vi.fn() }));
const robot = vi.hoisted(() => ({ setMood: vi.fn(), lookAt: vi.fn(), dispose: vi.fn() }));
const createZenRobot = vi.hoisted(() => vi.fn());
vi.mock('../../../shared/api.js', () => ({ api: vi.fn() }));
vi.mock('../../../shared/auth.jsx', () => ({ useAuth: () => auth }));
vi.mock('./zenRobot.js', () => ({ createZenRobot }));

const { default: LampLoginPage } = await import('../lamp-login/LampLoginPage.jsx');

const { markLogout } = await import('./goodbye.js');

const zen = () => document.querySelector('.zen-greeter');
const open = () => render(
  <MemoryRouter initialEntries={['/login']}>
    <Routes>
      <Route path="/login" element={<LampLoginPage />} />
      <Route path="/" element={<p>Home page</p>} />
    </Routes>
  </MemoryRouter>,
);
const signIn = async (user) => {
  await user.type(screen.getByLabelText('Email'), 'priya@example.com');
  await user.type(screen.getByLabelText('Password'), 'not-a-real-one');
  await user.click(screen.getByRole('button', { name: 'Sign In' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  auth.login.mockImplementation(async () => { auth.user = { id: 'u1' }; });
  createZenRobot.mockReturnValue(robot);
});
afterEach(cleanup);

describe('Zen on the sign-in page', () => {
  it('waves, reads along with the email and covers its eyes for the password', async () => {
    const user = userEvent.setup();
    open();
    await waitFor(() => expect(zen().dataset.mood).toBe('wave'));
    await user.click(screen.getByLabelText('Email'));
    expect(zen().dataset.mood).toBe('email');
    await user.click(screen.getByLabelText('Password'));
    expect(zen().dataset.mood).toBe('password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(zen().dataset.mood).toBe('password');
    await user.click(screen.getByLabelText('Remember me'));
    expect(zen().dataset.mood).not.toBe('password');
  });

  it('waves goodbye only when the page opens right after a logout', async () => {
    const user = userEvent.setup();
    open();
    await waitFor(() => expect(zen().dataset.mood).toBe('wave'));
    expect(screen.queryByText('See you soon!')).toBeNull();
    cleanup();
    markLogout();
    open();
    expect(await screen.findByText('See you soon!')).toBeTruthy();
    expect(zen().dataset.mood).toBe('bye');
    await user.click(screen.getByLabelText('Password'));
    expect(zen().dataset.mood).toBe('password');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60000);
    cleanup();
    open();
    await waitFor(() => expect(zen().dataset.mood).toBe('wave'));
    vi.restoreAllMocks();
  });

  it('is never given what is typed', async () => {
    const user = userEvent.setup();
    open();
    await waitFor(() => expect(robot.setMood).toHaveBeenCalled());
    await signIn(user);
    expect(JSON.stringify([createZenRobot.mock.calls.map((c) => c[1]), robot.setMood.mock.calls])).not.toMatch(/priya|not-a-real-one/);
  });

  it('shakes its head at a wrong password, and the form can be used again', async () => {
    const user = userEvent.setup();
    auth.login.mockRejectedValue(new Error('Invalid email or password'));
    open();
    await waitFor(() => expect(robot.setMood).toHaveBeenCalled());
    await signIn(user);
    expect(screen.getByRole('alert').textContent).toMatch(/Invalid/);
    await waitFor(() => expect(zen().dataset.mood).toBe('wrong'));
    expect(screen.getByRole('button', { name: 'Sign In' }).disabled).toBe(false);
  });

  it('gives a thumbs up, then the home page opens and the robot is cleared away', async () => {
    const user = userEvent.setup();
    open();
    await waitFor(() => expect(robot.setMood).toHaveBeenCalled());
    await signIn(user);
    await waitFor(() => expect(zen().dataset.mood).toBe('right'));
    expect(await screen.findByText('Home page', {}, { timeout: 3000 })).toBeTruthy();
    expect(robot.dispose).toHaveBeenCalled();
  });

  it('leaves signing in as it was when the device cannot draw 3D', async () => {
    const user = userEvent.setup();
    createZenRobot.mockImplementation(() => { throw new Error('no WebGL'); });
    open();
    await waitFor(() => expect(zen()).toBeNull());
    await signIn(user);
    expect(await screen.findByText('Home page', {}, { timeout: 500 })).toBeTruthy();
  });
});
