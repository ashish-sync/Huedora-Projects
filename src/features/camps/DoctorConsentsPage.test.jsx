import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DoctorConsentsPage from './DoctorConsentsPage.jsx';
import { campApi } from './campOpsApi.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('./useCampOpsAuth.js', () => ({ useCampOpsAuth: () => ({ canSeeDoctorConsents: () => access.allowed }) }));

const row = (id, doctorName, mobile, extra = {}) => ({
  id, doctorName, mobile, state: 'Maharashtra', consentDate: '23-12-2026', clientName: 'Demo Pharma', division: 'Cardio', method: 'BMD', campId: 'C-1',
  how: 'By code', status: 'active', validTill: '23-12-2027', laterCamps: 0, ...extra,
});
const show = () => render(<MemoryRouter><DoctorConsentsPage /></MemoryRouter>);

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
    const find = (value) => fireEvent.change(search, { target: { value } });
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
    const download = vi.spyOn(campApi, 'downloadDoctorConsents').mockRejectedValue(new Error('Try later'));
    fireEvent.click(screen.getByRole('button', { name: 'Download all (Excel)' }));
    expect(download).toHaveBeenCalled();
    expect(await screen.findByText('Try later')).toBeTruthy();
  });

  it('does not load anything for people without access', () => {
    access.allowed = false;
    const load = vi.spyOn(campApi, 'doctorConsents');
    show();
    expect(screen.getByText(/do not have access/)).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
  });
});
