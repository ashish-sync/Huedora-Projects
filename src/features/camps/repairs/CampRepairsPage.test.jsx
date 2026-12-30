import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CampRepairsPage from './CampRepairsPage.jsx';
import { CampRecoveryActionsProvider } from '../CampRecoveryActionsContext.jsx';
import { CampRecoveryHeaderActions } from '../components/CampRecoveryHeaderActions.jsx';
import { downloadActivityLogCsv } from '../../audit/activityLogExport.js';

const repairs = vi.fn();
const auth = { allowed: true };
vi.mock('../campOpsApi.js', () => ({ campApi: { repairs: () => repairs() } }));
vi.mock('../useCampOpsAuth.js', () => ({ useCampOpsAuth: () => ({ canSeeCampRepairs: () => auth.allowed }) }));
vi.mock('../../audit/activityLogExport.js', async (original) => ({ ...(await original()), downloadActivityLogCsv: vi.fn() }));

const row = (campId, extra) => ({
  key: `${extra.repair}:${campId}`, id: campId, campId, clientName: 'Acme', division: 'Cardio', campDate: '2026-12-28', hcwName: '', status: 'approved', ...extra,
});
const ROWS = [
  row('C-1', { repair: 'hcw', result: 'left', cause: 'moved', reason: 'clashes with camp C-9' }),
  row('C-2', { repair: 'hcw', result: 'left', cause: 'moved', reason: 'hiring was requested', hcwName: 'Meena' }),
  row('C-3', { repair: 'hcw', result: 'repaired', cause: 'moved', hcwName: 'Ravi' }),
  row('C-4', { repair: 'overtime', result: 'repaired', before: 888, after: 886.67 }),
  row('C-5', { repair: 'overtime', result: 'left', before: 888, after: 886.67, reason: 'payment was already confirmed or paid' }),
];

const show = () => render(
  <MemoryRouter><CampRecoveryActionsProvider><CampRecoveryHeaderActions exportOnly /><CampRepairsPage /></CampRecoveryActionsProvider></MemoryRouter>,
);

describe('CampRepairsPage', () => {
  beforeEach(() => {
    auth.allowed = true;
    repairs.mockResolvedValue({ data: { data: {
      jobs: { hcw: { status: 'completed', at: '2026-12-30T09:14:00.000Z' }, overtime: { status: 'completed', at: '2026-12-30T09:14:00.000Z' }, times: { status: 'completed', at: '2026-12-30T09:14:00.000Z' } }, rows: ROWS,
    } } });
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('says what was repaired, what was left and why', async () => {
    show();
    expect(await screen.findByText('The HCW was not put back: clashes with camp C-9.')).toBeTruthy();
    expect(screen.getByText(/hiring was requested\. Staff have assigned an HCW since\./)).toBeTruthy();
    expect(screen.getByText('Overtime corrected from ₹888.00 to ₹886.67.')).toBeTruthy();
    expect(screen.getByText(/Overtime stays at ₹888\.00 \(exact amount ₹886\.67\): payment was already confirmed or paid\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'C-1' }).getAttribute('href')).toBe('/camp-one/manage/C-1/edit');
  });

  it('shows only the camps that still need staff, and exports them', async () => {
    show();
    await screen.findByText('C-3');
    fireEvent.change(screen.getByRole('combobox', { name: 'Result' }), { target: { value: 'open' } });
    expect(screen.getByText('C-1')).toBeTruthy();
    for (const id of ['C-2', 'C-3', 'C-4', 'C-5']) expect(screen.queryByText(id)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    const [csv] = downloadActivityLogCsv.mock.calls[0];
    expect(csv).toContain('C-1');
    expect(csv).not.toContain('C-2');
  });

  it('is closed to people who are not admins', () => {
    auth.allowed = false;
    show();
    expect(screen.getByText(/You do not have access to Camp Repairs/)).toBeTruthy();
    expect(repairs).not.toHaveBeenCalled();
  });
});
