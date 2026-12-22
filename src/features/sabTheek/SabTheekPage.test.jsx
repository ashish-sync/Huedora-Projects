import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import SabTheekPage from './SabTheekPage.jsx';

vi.mock('../camps/monitoring/CampMonitoringPage.jsx', () => ({
  default: () => <div>Monitoring register</div>,
}));

vi.mock('../weather/WeatherWatchPanel.jsx', () => ({
  default: () => <div>Weather register</div>,
}));

describe('SabTheekPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders Sab Theek? shell with breadcrumbs and monitoring body', async () => {
    render(
      <MemoryRouter>
        <SabTheekPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Sab Theek?')).toBeTruthy();
    expect(screen.getByText('Monitoring register')).toBeTruthy();
  });

  it('switches to Weather Watch and opens it straight from ?view=weather', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SabTheekPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('tab', { name: 'Weather Watch' }));
    expect(await screen.findByText('Weather register')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Weather Watch' }).getAttribute('aria-selected')).toBe('true');
    cleanup();

    render(
      <MemoryRouter initialEntries={['/sab-theek?view=weather']}>
        <SabTheekPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Weather register')).toBeTruthy();
  });
});
