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
    // Less-used filters sit behind "More filters"
    expect(screen.queryByLabelText('Activity type')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    expect(screen.getByLabelText('Activity type')).toBeTruthy();
    expect(screen.getByLabelText('Severity')).toBeTruthy();
    expect(screen.getByLabelText('Record ID')).toBeTruthy();
    expect(screen.getByText('Approved a camp')).toBeTruthy();
    expect(screen.getByText('Camp One')).toBeTruthy();
    expect(screen.queryByText('camp_ops.approve')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Technical log' })).toBeNull();

    // The list row names who and what without repeating the title as a sentence
    expect(screen.getByText('priya@tylo.test')).toBeTruthy();
    expect(screen.getByText('26-10-0042')).toBeTruthy();
    expect(screen.queryByText(/priya@tylo.test approved a camp/i)).toBeNull();
    // Routine "Informational" / "Completed" badges are left off list rows
    expect(document.querySelector('.activity-log-row .activity-log-status')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Approved a camp/i }));
    expect(await screen.findByText('Event ID')).toBeTruthy();
    expect(screen.getAllByText(/priya@tylo.test approved a camp/i)).toHaveLength(1);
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

    expect(await screen.findByText('No activity matches these filters.')).toBeTruthy();
  });

  it('exports filtered activity rows from the Apply / Clear / Export row', async () => {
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
    expect(await screen.findByRole('button', { name: 'Apply' })).toBeTruthy();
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

describe('AuditPage auditor tools', () => {
  const CHANGED = {
    _id: 'a2',
    seq: 41,
    at: '2026-12-20T06:12:00.000Z',
    actorEmail: 'asha@tylo.test',
    actorName: 'Asha',
    action: 'RECORD.UPDATE',
    title: 'Changed a product',
    entityType: 'logistics_products',
    entityId: 'prod-7',
    result: 'SUCCESS',
    before: { price: '100', _label: 'Glucometer' },
    after: { price: '120', _label: 'Glucometer' },
    changes: [{ field: 'price', label: 'Price', from: '100', to: '120' }],
    changeCount: 1,
  };

  beforeEach(() => {
    authState.can = () => true;
    authState.isAdmin = () => true;
    api.mockImplementation(async (path) => {
      const p = String(path);
      if (p === '/audit-logs/integrity') {
        return { data: { ok: false, checked: 40, firstSeq: 1, lastSeq: 41, checkedAt: '2026-12-22T06:00:00.000Z', problems: [{ kind: 'changed', seq: 7, note: 'Entry 7 was changed after it was written' }], archives: [] } };
      }
      if (p === '/audit-logs/archives') return { data: { liveMonths: 12, months: [{ month: '2025-03', count: 3, chainHolds: true }] } };
      if (p.startsWith('/audit-logs/a2')) return { data: CHANGED };
      return { data: [CHANGED], meta: { page: 1, limit: 25, total: 1, pages: 1 } };
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('reads as a sentence, shows a before/after table and jumps to the record history', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AuditPage /></MemoryRouter>);
    expect(await screen.findByText('Changed a product')).toBeTruthy();
    expect(screen.getByText('Glucometer')).toBeTruthy();
    expect(screen.getByText('Asha')).toBeTruthy();
    expect(screen.getByText('1 field changed')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Changed a product/i }));
    expect(await screen.findByRole('columnheader', { name: 'Before' })).toBeTruthy();
    expect(screen.getByText('Asha (asha@tylo.test) changed a product (Glucometer).')).toBeTruthy();
    expect(screen.getAllByText('100').length).toBeGreaterThan(0);
    expect(screen.getAllByText('120').length).toBeGreaterThan(0);
    expect(screen.getByText('41')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /See all activity on this record/i }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('entityId=prod-7')));
    const last = api.mock.calls.map((c) => String(c[0])).filter((p) => p.startsWith('/audit-logs?')).pop();
    expect(last).not.toContain('from=');
    expect(screen.getByText(/All activity on record/)).toBeTruthy();
  });

  it('counts extra filters that are in use while they are hidden', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AuditPage /></MemoryRouter>);
    await screen.findByText('Changed a product');
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    await user.type(screen.getByLabelText('Employee'), 'asha');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('employee=asha')));
    await user.click(screen.getByRole('button', { name: /Fewer filters/ }));
    expect(screen.queryByLabelText('Employee')).toBeNull();
    expect(screen.getByRole('button', { name: /More filters/ }).textContent).toContain('1');
  });

  it('searches, checks integrity and lists archived months', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AuditPage /></MemoryRouter>);
    await screen.findByText('Changed a product');
    await user.type(screen.getByLabelText('Search activity'), 'Glucometer');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining('q=Glucometer')));

    await user.click(screen.getByRole('button', { name: 'Check integrity' }));
    expect(await screen.findByText(/Problems found: 1 entry changed or missing/)).toBeTruthy();
    expect(screen.getByText(/Entry 7 was changed/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Archived months' }));
    expect(await screen.findByText('2025-03')).toBeTruthy();
    expect(screen.getByText('Intact')).toBeTruthy();
  });

  it('hides integrity and archive tools from people without full access', async () => {
    authState.isAdmin = () => false;
    render(<MemoryRouter><AuditPage /></MemoryRouter>);
    await screen.findByText('Changed a product');
    expect(screen.queryByRole('button', { name: 'Check integrity' })).toBeNull();
  });
});
