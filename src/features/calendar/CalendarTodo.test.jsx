import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CalendarTodo from './CalendarTodo.jsx';

const { apiMock } = vi.hoisted(() => ({
  apiMock: vi.fn(),
}));

vi.mock('../../shared/api.js', () => ({
  api: (...args) => apiMock(...args),
}));

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u-alice', fullName: 'Alice Admin' },
    can: () => true,
    loading: false,
  }),
}));

function localIsoAt(hours = 9, minutes = 0) {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

function dayButtonNameForToday() {
  // Matches CalendarTodo aria-label: `${weekday}, DD-MM-YYYY` with optional event suffix.
  return new RegExp(`,\\s*${String(new Date().getDate()).padStart(2, '0')}-\\d{2}-\\d{4}`, 'i');
}

describe('CalendarTodo', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockImplementation(async (path, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (String(path).startsWith('/calendar/events') && method === 'GET') {
        return {
          data: [
            {
              id: 'e-1',
              kind: 'task',
              title: 'Prep HCW list',
              body: 'Confirm camps',
              startAt: localIsoAt(9, 0),
              endAt: localIsoAt(10, 0),
              status: 'open',
              canEdit: true,
              canRespond: false,
              ownerId: 'u-alice',
              participants: [],
            },
            {
              id: 'e-pending',
              kind: 'availability_request',
              title: 'Sync with Bob',
              body: '',
              startAt: localIsoAt(11, 0),
              endAt: localIsoAt(12, 0),
              status: 'pending',
              canEdit: true,
              canRespond: false,
              ownerId: 'u-alice',
              participants: [{ id: 'u-bob', fullName: 'Bob Ops' }],
            },
            {
              id: 'e-approved',
              kind: 'availability_request',
              title: 'Approved standup',
              body: '',
              startAt: localIsoAt(14, 0),
              endAt: localIsoAt(14, 30),
              status: 'accepted',
              canEdit: true,
              canRespond: false,
              ownerId: 'u-alice',
              participants: [{ id: 'u-bob', fullName: 'Bob Ops' }],
            },
          ],
        };
      }
      if (path === '/calendar/directory') {
        return {
          data: [{ id: 'u-bob', fullName: 'Bob Ops', designation: 'Operations' }],
        };
      }
      if (path === '/calendar/summary') {
        return { data: { openTasks: 1, pendingRequests: 1, badge: 2 } };
      }
      if (path === '/calendar/events' && method === 'POST') {
        return {
          data: {
            id: 'e-2',
            kind: options.body?.kind || 'task',
            title: options.body?.title,
            body: options.body?.body,
            startAt: options.body?.startAt,
            endAt: options.body?.endAt,
            status: options.body?.kind === 'availability_request' ? 'pending' : 'open',
            canEdit: true,
            canRespond: false,
            ownerId: 'u-alice',
            participants: options.body?.peerUserId ? [{ id: options.body.peerUserId, fullName: 'Bob Ops' }] : [],
          },
        };
      }
      if (String(path).includes('/accept') && method === 'POST') {
        return { data: { id: 'e-pending', status: 'accepted' } };
      }
      if (String(path).includes('/decline') && method === 'POST') {
        return { data: { id: 'e-pending', status: 'declined' } };
      }
      throw new Error(`Unexpected path: ${method} ${path}`);
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the current month and creates a colleague invite as availability_request', async () => {
    const user = userEvent.setup();
    const onBadgeChange = vi.fn();
    render(<CalendarTodo onBadgeChange={onBadgeChange} />);

    expect(await screen.findByRole('grid', {}, { timeout: 10000 })).toBeTruthy();
    await waitFor(() => expect(onBadgeChange).toHaveBeenCalledWith(2));

    expect(screen.getByRole('button', { name: 'Go to today' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('dialog', { name: 'Create calendar item' })).toBeTruthy();
    expect(screen.getByLabelText('What needs to happen?')).toBeTruthy();
    expect(screen.getByLabelText('Date')).toBeTruthy();
    expect(screen.getByLabelText('Time')).toBeTruthy();
    expect(screen.getByLabelText('Colleague')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Bob' })).toBeTruthy();

    await user.type(screen.getByRole('textbox', { name: 'What needs to happen?' }), 'Call vendor');
    await user.selectOptions(screen.getByLabelText('Colleague'), 'u-bob');
    expect(
      screen.getByText(/Booked on both calendars only after they accept/i),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(apiMock).toHaveBeenCalledWith(
        '/calendar/events',
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({
            kind: 'availability_request',
            title: 'Call vendor',
            peerUserId: 'u-bob',
          }),
        }),
      );
    });
  }, 20000);

  it('opens day peek one-liners with Pending and Approved status on a highlighted date', async () => {
    const user = userEvent.setup();
    render(<CalendarTodo />);

    expect(await screen.findByRole('grid')).toBeTruthy();
    expect(await screen.findByText('Pending')).toBeTruthy();
    expect(screen.getByText('Approved')).toBeTruthy();

    const dayCell = screen.getByRole('button', { name: dayButtonNameForToday() });
    expect(dayCell.className).toMatch(/has-events/);
    await user.click(dayCell);

    const peek = await screen.findByRole('dialog', { name: /Events on/i });
    expect(within(peek).getByText('Sync with Bob')).toBeTruthy();
    expect(within(peek).getByText('Approved standup')).toBeTruthy();
    expect(within(peek).getByText('Prep HCW list')).toBeTruthy();
    expect(within(peek).getAllByText('Pending').length).toBeGreaterThan(0);
    expect(within(peek).getAllByText('Approved').length).toBeGreaterThan(0);
    expect(within(peek).getAllByText(/Bob Ops/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog', { name: 'Create calendar item' })).toBeNull();
  }, 15000);

  it('opens add-entry from the Add button, not from an empty date click', async () => {
    const user = userEvent.setup();
    render(<CalendarTodo compact />);

    expect(await screen.findByRole('grid')).toBeTruthy();
    const emptyDay = Array.from(screen.getAllByRole('button')).find(
      (btn) =>
        /,\s*\d{2}-\d{2}-\d{4}/i.test(btn.getAttribute('aria-label') || '') &&
        !/\d+\s+item/i.test(btn.getAttribute('aria-label') || ''),
    );
    expect(emptyDay).toBeTruthy();
    await user.click(emptyDay);
    expect(screen.queryByRole('dialog', { name: 'Create calendar item' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: /Events on/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('dialog', { name: 'Create calendar item' })).toBeTruthy();
    expect(screen.getByLabelText('What needs to happen?')).toBeTruthy();
    expect(screen.getByLabelText('Date')).toBeTruthy();
    expect(screen.getByLabelText('Time')).toBeTruthy();
    expect(screen.getByLabelText('Colleague')).toBeTruthy();
  }, 15000);
});
