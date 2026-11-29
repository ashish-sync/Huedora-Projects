import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AuditPage from './AuditPage.jsx';

const api = vi.fn();
const authState = { can: () => true, isAdmin: () => false };

vi.mock('../../shared/api.js', () => ({
  api: (...args) => api(...args),
}));

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => authState,
}));

const ROW = {
  _id: 'a1',
  at: '2026-10-31T06:12:00.000Z',
  actorEmail: 'priya@tylo.test',
  action: 'camp_ops.approve',
  entityType: 'camp_ops_camp',
  entityId: 'camp-1',
  result: 'SUCCESS',
  after: { campId: '26-10-0042' },
};

describe('AuditPage Activity Log', () => {
  beforeEach(() => {
    authState.can = () => true;
    authState.isAdmin = () => false;
    api.mockImplementation(async (path) => {
      if (String(path).startsWith('/audit-logs/')) {
        return { data: ROW };
      }
      return {
        data: [ROW],
        meta: { page: 1, limit: 25, total: 1, pages: 1 },
      };
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows a business title instead of the event code and opens details on click', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuditPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Activity Log' })).toBeTruthy();
    expect(screen.queryByText('Total Records')).toBeNull();
    expect(screen.getByLabelText('Activity type')).toBeTruthy();
    expect(screen.getByLabelText('Severity')).toBeTruthy();
    expect(screen.getByLabelText('Record ID')).toBeTruthy();
    expect(screen.getByText('Approved a camp')).toBeTruthy();
    expect(screen.getByText('Camp One')).toBeTruthy();
    expect(screen.queryByText('camp_ops.approve')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Technical log' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Approved a camp/i }));
    expect(await screen.findByText(/priya@tylo.test approved a camp/i)).toBeTruthy();
    expect(await screen.findByText('Event ID')).toBeTruthy();
    expect(screen.getAllByText('26-10-0042').length).toBeGreaterThan(0);

    const closeBtn = screen.getByRole('button', { name: /Close activity detail/i });
    await user.click(closeBtn);
    expect(screen.queryByRole('region', { name: 'Activity details' })).toBeNull();
  });

  it('keeps the raw technical log behind admin access', async () => {
    authState.isAdmin = () => true;
    render(
      <MemoryRouter>
        <AuditPage />
      </MemoryRouter>,
    );

    const techTab = await screen.findByRole('tab', { name: 'Technical log' });
    await userEvent.setup().click(techTab);
    await waitFor(() => {
      expect(screen.getByText('camp_ops.approve')).toBeTruthy();
    });
  });

  it('shows an explicit empty state when no activity matches', async () => {
    api.mockResolvedValueOnce({
      data: [],
      meta: { page: 1, limit: 25, total: 0, pages: 0 },
    });

    render(
      <MemoryRouter>
        <AuditPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/No activity records found matching the selected filter criteria/i)).toBeTruthy();
  });

  it('exports filtered activity rows from the Submit / Clear / Export row', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:activity-log');
    const revokeObjectURL = vi.fn();
    const click = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = originalCreateElement(tag);
      if (tag === 'a') el.click = click;
      return el;
    });

    render(
      <MemoryRouter>
        <AuditPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Export' }));

    await waitFor(() => {
      expect(click).toHaveBeenCalled();
    });
    expect(api.mock.calls.some(([path]) => String(path).includes('/audit-logs?'))).toBe(true);
    expect(createObjectURL).toHaveBeenCalled();

    document.createElement.mockRestore();
    vi.unstubAllGlobals();
  });
});
