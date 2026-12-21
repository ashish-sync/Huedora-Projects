import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api, downloadExcel } from '../../shared/api.js';
import BreakBoard from './BreakBoard.jsx';
import BreaksHost from './BreaksHost.jsx';
import { playAlarm } from './alertSound.js';
import { QUOTES, greetingFor, quoteFor } from './greetings.js';

vi.mock('../../shared/api.js', () => ({ api: vi.fn(), downloadExcel: vi.fn() }));
vi.mock('./alertSound.js', () => ({
  isSoundOn: vi.fn(() => true),
  turnSoundOn: vi.fn(async () => true),
  turnSoundOff: vi.fn(),
  playAlarm: vi.fn(),
}));

const USER = { id: 'u1', fullName: 'Priya Shah' };
const SHIFT = '9:00 am to 6:00 pm';
const ROW = {
  userId: 'u2', name: 'Ravi Kumar', pcName: 'Desk 2', status: 'on_break', over: false, alerts: [], shift: SHIFT,
  startedAt: Date.now(), since: Date.now(), usedMs: 600_000, breakCount: 1, missedSlots: 0,
};
const board = (rows) => ({ data: { isToday: true, maxOnBreak: 3, limitMs: 3_600_000, onBreak: 1, rows } });

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const open = async () => {
  render(<BreaksHost user={USER} />);
  await act(() => vi.advanceTimersByTimeAsync(1300));
};

describe('morning greeting', () => {
  it('shows nothing and asks only once while Break Monitoring is off', async () => {
    api.mockResolvedValue({ data: { enabled: false } });
    await open();
    fireEvent.focus(window);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('greets by first name with the shift, and closes without asking anything', async () => {
    api.mockResolvedValue({ data: { enabled: true, greeting: { shift: SHIFT } } });
    await open();
    expect(await screen.findByRole('heading', { name: /Priya!/ })).toBeTruthy();
    expect(screen.getByRole('dialog').textContent).toContain(SHIFT);
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Let’s go' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('never breaks the app when the server fails', async () => {
    api.mockRejectedValue(new Error('down'));
    await open();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('uses India time and one quote a day', () => {
    expect(greetingFor(new Date('2026-12-21T09:00:00+05:30'))).toBe('Good morning');
    expect(greetingFor(new Date('2026-12-21T13:00:00+05:30'))).toBe('Good afternoon');
    expect(QUOTES).toContain(quoteFor('2026-12-21'));
    expect(quoteFor('2026-12-21')).not.toBe(quoteFor('2026-12-22'));
  });
});

describe('admin board', () => {
  it('marks someone who is not in, and never someone who is working', async () => {
    const away = { ...ROW, userId: 'u3', name: 'Asha Rao', status: 'away', startedAt: null, since: null, breakCount: 0 };
    api.mockImplementation(async (path) => (path === '/breaks/marks' ? { data: { marked: 1, skipped: 0 } } : board([ROW, away])));
    render(<BreakBoard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Mark attendance: Asha Rao' }));
    expect(screen.queryByRole('button', { name: 'Mark attendance: Ravi Kumar' })).toBeNull();
    fireEvent.click(screen.getByLabelText('On leave'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    const [, { body }] = api.mock.calls.find(([path]) => path === '/breaks/marks');
    expect(body).toMatchObject({ userId: 'u3', mark: 'leave' });
    expect(body.from).toBe(body.to);
  });

  it('shows totals for a range, exports it, and goes back to today', async () => {
    const total = { userId: 'u2', name: 'Ravi Kumar', pcName: 'Desk 2', present: 3, absent: ['2026-12-02'], leave: [], holiday: [], notMarked: [], breakCount: 6, missedSlots: 0, usedMs: 9_000_000, averageMs: 3_000_000, overDays: 1 };
    api.mockImplementation(async (path) => (path.startsWith('/breaks/summary') ? { data: { holidays: ['2026-12-03'], rows: [total] } } : board([ROW])));
    render(<BreakBoard />);
    await screen.findByText('Ravi Kumar');
    const from = screen.getByLabelText('From date');
    fireEvent.change(from, { target: { value: '01-12-2020' } });
    fireEvent.blur(from);
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText('2 h 30 min')).toBeTruthy();
    expect(screen.getByText('02-12-2026')).toBeTruthy();
    expect(screen.getByText(/Office holidays: 03-12-2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(downloadExcel).toHaveBeenCalledWith(expect.stringMatching(/^\/breaks\/export\?from=2020-12-01&to=/), expect.any(String)));
    fireEvent.click(await screen.findByRole('button', { name: 'Today' }));
    expect(await screen.findByText(/on break/)).toBeTruthy();
  });

  it('refreshes every 5 seconds and rings only while an alert is open', async () => {
    api.mockResolvedValue(board([ROW]));
    render(<BreakBoard />);
    expect(await screen.findByText('Ravi Kumar')).toBeTruthy();
    expect(playAlarm).not.toHaveBeenCalled();

    api.mockResolvedValue(board([{ ...ROW, status: 'not_registered', alerts: ['not_registered'] }]));
    await act(() => vi.advanceTimersByTimeAsync(5100));
    expect(screen.getByRole('alert').textContent).toMatch(/Ravi Kumar is locked without a break slot/);
    expect(playAlarm).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(16_000));
    expect(playAlarm).toHaveBeenCalledTimes(2);

    api.mockResolvedValue(board([ROW]));
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge alert for Ravi Kumar' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(api).toHaveBeenCalledWith('/breaks/acknowledge', { method: 'POST', body: { userId: 'u2', alert: 'not_registered' } });
  });
});
