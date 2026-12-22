import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PerformancePage from './PerformancePage.jsx';
import { biggestGap, campIssues } from './scoreDisplay.js';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../shared/api.js', () => ({ api }));

const KPIS = [
  { key: 'kept', label: 'Camps kept', weight: 30, floor: 85, target: 98, help: 'Kept.' },
  { key: 'punctuality', label: 'Punctuality', weight: 25, floor: 70, target: 95, help: 'On time.' },
];
const RULES = { minCamps: 5, strong: 85, onTrack: 70 };
const CAMP = {
  id: 'c1', campId: '26-12-0001', date: '2026-12-10', startTime: '10:00', city: 'Pune', clientName: 'Acme', held: true,
  arrival: '10:10', arrivalSource: 'server', timeMismatch: true, note: '',
  results: { kept: 1, punctuality: 0.5, selfie: 0, grooming: null, escalations: 1 },
};
const row = (key, name, extra) => ({
  key, name, category: 'Nurse', camps: [CAMP], score: 90, band: 'strong', reason: '',
  kpis: [{ key: 'kept', percent: 100, points: 100, measured: 1, camps: 1 }, { key: 'punctuality', percent: 50, points: 0, measured: 1, camps: 1 }],
  trend: [{ month: '2026-10', score: null }, { month: '2026-11', score: 81 }, { month: '2026-12', score: 90 }],
  ...extra,
});
const DATA = {
  kpis: KPIS, rules: RULES, skipped: { open: 2, unnamed: 1 },
  rows: [row('a', 'Anita'), row('b', 'Bala', { score: null, band: 'none', reason: 'few_camps' })],
};
const show = () => render(<MemoryRouter><PerformancePage /></MemoryRouter>);

describe('PerformancePage', () => {
  beforeEach(() => api.mockResolvedValue({ data: DATA }));
  afterEach(() => { cleanup(); api.mockReset(); });

  it('shows scores, why someone has none, and camps left out', async () => {
    show();
    const anita = (await screen.findByText('Anita')).closest('tr');
    expect(within(anita).getByText('Strong')).toBeTruthy();
    expect(within(anita).getByText('Punctuality')).toBeTruthy();
    expect(screen.getByText('1 of 5 camps needed')).toBeTruthy();
    expect(screen.getByText(/2 camps not counted yet/)).toBeTruthy();
    expect(screen.getByText(/1 cancelled camp not counted/)).toBeTruthy();
  });

  it('opens a worker to the camps behind the score', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: "Show the camps behind Anita's score" }));
    const camps = screen.getByRole('region', { name: 'Camps counted for Anita' });
    expect(within(camps).getByRole('link', { name: '26-12-0001' }).getAttribute('href')).toBe('/camp-one/manage/c1/edit');
    expect(within(camps).getByText('6 to 15 minutes late')).toBeTruthy();
    expect(within(camps).getByText('In Time differs, please check')).toBeTruthy();
  });

  it('filters by group and name, and loads another month', async () => {
    show();
    await screen.findByText('Anita');
    fireEvent.click(screen.getByRole('button', { name: /Not enough data/ }));
    expect(screen.queryByText('Anita')).toBeNull();
    fireEvent.change(screen.getByLabelText('Search by name'), { target: { value: 'zz' } });
    expect(screen.getByText('No one matches')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-01' } });
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('/performance/hcw?month=2026-01', expect.anything()));
  });

  it('says so when scores cannot be loaded', async () => {
    api.mockRejectedValue(new Error('Only Admin or Super Admin can see healthcare worker scores'));
    show();
    expect(await screen.findByText(/Only Admin or Super Admin/)).toBeTruthy();
  });
});

describe('scoreDisplay', () => {
  it('names the measure that costs the most and what went wrong', () => {
    expect(biggestGap(DATA.rows[0], KPIS).key).toBe('punctuality');
    expect(campIssues(CAMP)).toEqual(['6 to 15 minutes late', 'In Selfie late or away from the clinic']);
    expect(campIssues({ held: false, note: 'HCW Backout' })).toEqual(['Camp lost: HCW Backout']);
  });
});
