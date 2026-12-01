import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampRecoveryPanel } from './CampRecoveryPanel.jsx';
import { campApi } from '../campOpsApi.js';

vi.mock('../campOpsApi.js', () => ({
  campApi: {
    list: vi.fn(),
    restore: vi.fn(),
    restoreBatch: vi.fn(),
  },
}));

vi.mock('../../../shared/api.js', () => ({
  apiFetch: vi.fn(),
}));

describe('CampRecoveryPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders manage-style deleted camps table with filters and actions', async () => {
    campApi.list.mockResolvedValue({
      data: {
        data: [
          {
            _id: 'del-1',
            campId: 'CAMP-100',
            clientName: 'Acme Health',
            campaignType: 'Cardio',
            campaignName: 'Camp',
            campDate: '2026-10-01',
            status: 'cancelled',
            deletedAt: '2026-10-02T10:00:00.000Z',
            deletionReason: 'Duplicate',
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, pages: 1 },
      },
    });

    const user = userEvent.setup();
    render(<CampRecoveryPanel enabled standalone />);

    expect(await screen.findByText('Acme Health')).toBeTruthy();
    expect(screen.getByText('CAMP-100')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export inventory' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy();
    expect(screen.getByLabelText('Search camps')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => {
      expect(campApi.list).toHaveBeenCalled();
    });
    expect(campApi.list.mock.calls.some(([params]) => params?.deleted === '1')).toBe(true);
  });
});
