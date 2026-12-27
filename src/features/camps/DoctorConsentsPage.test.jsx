import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DoctorConsentsPage from './DoctorConsentsPage.jsx';
import { CampRecoveryActionsProvider } from './CampRecoveryActionsContext.jsx';
import { CampRecoveryHeaderActions } from './components/CampRecoveryHeaderActions.jsx';
import { campApi } from './campOpsApi.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('./useCampOpsAuth.js', () => ({ useCampOpsAuth: () => ({ canSeeDoctorConsents: () => access.allowed }) }));

const row = (id, doctorName, mobile, extra = {}) => ({
  id, doctorName, mobile, state: 'Maharashtra', consentDate: '23-12-2026', clientName: 'Demo Pharma', division: 'Cardio', method: 'BMD', campId: 'C-1',
  how: 'By code', status: 'active', validTill: '23-12-2027', laterCamps: 0, ...extra,
});
const show = () => render(<MemoryRouter><CampRecoveryActionsProvider><CampRecoveryHeaderActions exportOnly /><DoctorConsentsPage /></CampRecoveryActionsProvider></MemoryRouter>);

describe('DoctorConsentsPage', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); access.allowed = true; });

  it('lists the four details, searches by name, number or state, and downloads', async () => {
    vi.spyOn(campApi, 'doctorConsents').mockResolvedValue({ data: { data: [
      row('1', 'Rao', '9812345670', { laterCamps: 2 }), row('2', 'Mehta', '', { state: 'Gujarat', division: 'Diabetes', method: 'HbA1c', status: 'one_camp', validTill: '', how: 'Signed paper form' }),
    ] } });
    show();
    for (const text of ['Rao', '9812345670', 'Maharashtra', 'Till 23-12-2027', 'Used for 2 later camps']) expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getAllByText('23-12-2026')).toHaveLength(2);
    const search = screen.getByRole('searchbox');
    const find = (value) => { fireEvent.change(search, { target: { value } }); fireEvent.click(screen.getByRole('button', { name: 'Search' })); };
    find('+91 98123 45670');
    expect(screen.queryByText('Mehta')).toBeNull();
    find('gujarat');
    expect(screen.queryByText('Rao')).toBeNull();
    expect(screen.getByText('One camp only')).toBeTruthy();
    find('hba1c');
    expect(screen.queryByText('Rao')).toBeNull();
    find('cardio');
    expect(screen.queryByText('Mehta')).toBeNull();
    find('nobody');
    expect(screen.getByText('No one matches')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export' }).disabled).toBe(true);
    find('');
    expect(screen.queryByRole('button', { name: /Restore/ })).toBeNull();
    const download = vi.spyOn(campApi, 'downloadDoctorConsents').mockResolvedValue();
    const exportWith = async (name) => {
      await waitFor(() => expect(screen.getByRole('button', { name }).disabled).toBe(false));
      fireEvent.click(screen.getByRole('button', { name }));
    };
    await exportWith('Export');
    expect(download).toHaveBeenLastCalledWith(undefined);
    find('gujarat');
    await exportWith('Export');
    expect(download).toHaveBeenLastCalledWith(['2']);
    find('');
    fireEvent.click(screen.getByLabelText('Select Rao, C-1'));
    download.mockRejectedValue(new Error('Try later'));
    await exportWith('Export (1)');
    expect(download).toHaveBeenLastCalledWith(['1']);
    expect(await screen.findByText('Try later')).toBeTruthy();
  });

  it('shows 20 rows a page, and clears the ticks on the next page', async () => {
    vi.spyOn(campApi, 'doctorConsents').mockResolvedValue({ data: { data: Array.from({ length: 25 }, (_, i) => row(String(i), `Doctor ${i}`, '')) } });
    show();
    expect(await screen.findByText('Doctor 19')).toBeTruthy();
    expect(screen.queryByText('Doctor 20')).toBeNull();
    fireEvent.click(screen.getByLabelText('Select all'));
    expect(screen.getByRole('button', { name: 'Export (20)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByText('Doctor 24')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
  });

  it('does not load anything for people without access', () => {
    access.allowed = false;
    const load = vi.spyOn(campApi, 'doctorConsents');
    show();
    expect(screen.getByText(/do not have access/)).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });
});
