import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampRecoveryPanel } from './CampRecoveryPanel.jsx';
import { CampRecoveryHeaderActions } from './CampRecoveryHeaderActions.jsx';
import { CampRecoveryActionsProvider } from '../CampRecoveryActionsContext.jsx';
import { campApi } from '../campOpsApi.js';

vi.mock('../campOpsApi.js', () => ({
  campApi: {
    list: vi.fn(),
    restore: vi.fn(),
    restoreBatch: vi.fn(),
  },
}));

function renderRecovery() {
  return render(
    <CampRecoveryActionsProvider>
      <CampRecoveryHeaderActions />
      <CampRecoveryPanel enabled standalone />
    </CampRecoveryActionsProvider>,
  );
}

describe('CampRecoveryPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders manage-style deleted camps table with header Restore/Export only', async () => {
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
    renderRecovery();

    expect(await screen.findByText('Acme Health')).toBeTruthy();
    expect(screen.getByText('CAMP-100')).toBeTruthy();
    const headerRestore = screen.getByRole('button', { name: 'Restore' });
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export inventory' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
    expect(headerRestore.disabled).toBe(true);
    expect(headerRestore.className).toMatch(/secondary/);
    expect(screen.getByLabelText('Search camps')).toBeTruthy();

    await user.click(screen.getByLabelText('Select CAMP-100'));
    const selectedRestore = screen.getByRole('button', { name: 'Restore (1)' });
    expect(selectedRestore.disabled).toBe(false);
    expect(selectedRestore.className).not.toMatch(/secondary/);

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => {
      expect(campApi.list).toHaveBeenCalled();
    });
    expect(campApi.list.mock.calls.some(([params]) => params?.deleted === '1')).toBe(true);
  });

  it('exports current deleted-camps filter scope from the header Export action', async () => {
    campApi.list
      .mockResolvedValueOnce({
        data: {
          data: [{
            _id: 'del-1',
            campId: 'CAMP-100',
            clientName: 'Acme Health',
            campaignType: 'Cardio',
            campaignName: 'Camp',
            campDate: '2026-10-01',
            status: 'cancelled',
            deletedAt: '2026-10-02T10:00:00.000Z',
            deletionReason: 'Duplicate',
          }],
          pagination: { page: 1, limit: 20, total: 1, pages: 1 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [{
            _id: 'del-1',
            campId: 'CAMP-100',
            clientName: 'Acme Health',
            campaignType: 'Cardio',
            campaignName: 'Camp',
            campDate: '2026-10-01',
            status: 'cancelled',
            deletedAt: '2026-10-02T10:00:00.000Z',
            deletionReason: 'Duplicate',
          }],
        },
      });

    const user = userEvent.setup();
    renderRecovery();
    expect(await screen.findByText('Acme Health')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => {
      expect(campApi.list.mock.calls.length).toBeGreaterThan(1);
    });
    const exportCall = campApi.list.mock.calls.find(([params]) => params?.limit === 5000);
    expect(exportCall?.[0]).toMatchObject({ deleted: '1', page: 1, limit: 5000 });
  });
});
