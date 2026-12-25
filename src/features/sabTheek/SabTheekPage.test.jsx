import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SabTheekPage from './SabTheekPage.jsx';

vi.mock('../camps/monitoring/CampMonitoringPage.jsx', () => ({
  default: () => <div>Monitoring register</div>,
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
    expect(await screen.findByRole('heading', { level: 1, name: 'Sab Theek?' })).toBeTruthy();
    expect(screen.getByText('Monitoring register')).toBeTruthy();
  });
});
