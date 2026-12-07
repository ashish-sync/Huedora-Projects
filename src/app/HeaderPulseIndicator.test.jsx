import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import HeaderPulseIndicator from './HeaderPulseIndicator.jsx';

const checkServerLive = vi.fn();

vi.mock('../shared/api.js', () => ({
  apiUrl: (path) => path,
  checkServerLive: (...args) => checkServerLive(...args),
}));

function LocationProbe() {
  const { pathname } = useLocation();
  return <div data-testid="location">{pathname}</div>;
}

function renderPulse(entry = '/') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <HeaderPulseIndicator />
      <LocationProbe />
      <Routes>
        <Route path="/sab-theek" element={<div>Sab Theek page</div>} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HeaderPulseIndicator', () => {
  beforeEach(() => {
    checkServerLive.mockReset();
    checkServerLive.mockResolvedValue({ live: true, status: 'ok' });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { status: 'ok', ready: true } }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens Sab Theek? monitoring from the header control', async () => {
    const user = userEvent.setup();
    renderPulse('/');

    const trigger = await screen.findByRole('button', { name: /Sab Theek \?/i });
    expect(trigger).toBeTruthy();

    await waitFor(() => {
      expect(checkServerLive).toHaveBeenCalled();
    });

    await user.click(trigger);
    expect((await screen.findByTestId('location')).textContent).toBe('/sab-theek');
    expect(screen.getByText('Sab Theek page')).toBeTruthy();
  });
});
