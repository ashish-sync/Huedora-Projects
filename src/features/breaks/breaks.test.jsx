import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api } from '../../shared/api.js';
import BreakBoard from './BreakBoard.jsx';
import BreaksHost from './BreaksHost.jsx';
import { playAlarm } from './alertSound.js';
import { QUOTES, greetingFor, quoteFor } from './greetings.js';

vi.mock('../../shared/api.js', () => ({ api: vi.fn() }));
vi.mock('./alertSound.js', () => ({
  isSoundOn: vi.fn(() => true),
  turnSoundOn: vi.fn(async () => true),
  turnSoundOff: vi.fn(),
  playAlarm: vi.fn(),
}));

const USER = { id: 'u1', fullName: 'Priya Shah' };
const SHIFTS = [{ id: 'A', label: '9:00 am to 6:00 pm' }, { id: 'B', label: '9:30 am to 6:30 pm' }];
const ROW = {
  userId: 'u2', name: 'Ravi Kumar', pcName: 'Desk 2', status: 'on_break', over: false, alerts: [], shift: SHIFTS[0].label,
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

  it('greets by first name and starts the chosen shift', async () => {
    api.mockImplementation(async (path) => (path === '/breaks/me' ? { data: { enabled: true, shifts: SHIFTS, suggested: 'B' } } : { data: {} }));
    await open();
    expect(await screen.findByRole('heading', { name: /Priya!/ })).toBeTruthy();
    expect(screen.getByLabelText(SHIFTS[1].label).checked).toBe(true);
    fireEvent.click(screen.getByLabelText(SHIFTS[0].label));
    fireEvent.click(screen.getByRole('button', { name: 'Start my shift' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api).toHaveBeenLastCalledWith('/breaks/start', { method: 'POST', body: { shift: 'A' } });
  });

  it('closes on Not now without starting, and never breaks the app when the server fails', async () => {
    api.mockResolvedValue({ data: { enabled: true, shifts: SHIFTS, suggested: 'A' } });
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
    cleanup();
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
  it('lets an admin correct a wrong shift', async () => {
    api.mockResolvedValue({ data: { ...board([{ ...ROW, shiftId: 'A' }]).data, shifts: SHIFTS } });
    render(<BreakBoard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change shift: Ravi Kumar' }));
    expect(screen.getByRole('button', { name: 'Save shift' }).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(SHIFTS[1].label));
    fireEvent.click(screen.getByRole('button', { name: 'Save shift' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api).toHaveBeenCalledWith('/breaks/shift', { method: 'PUT', body: { userId: 'u2', shift: 'B' } });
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
