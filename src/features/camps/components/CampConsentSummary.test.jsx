import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampConsentSummary } from './CampConsentSummary.jsx';
import { campApi } from '../campOpsApi.js';
import { buildSectionPayload } from '../utils/clientMasterSections.js';
import { recordToForm } from '../utils/clientMasterValidation.js';

const counts = { total: 3, complete: 2, byCode: 1, byPaper: 1, declined: 1, mostOnOnePhone: 3 };
const doctor = { role: 'doctor', name: 'Dr Rao', status: 'verified' };
function answer(summary) {
  vi.spyOn(campApi, 'consentSummary').mockResolvedValue({ data: { data: summary } });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CampConsentSummary', () => {
  it('stays hidden for camps without digital consent', async () => {
    answer({ enabled: false, campConsent: null, patients: { ...counts, total: 0 } });
    const { container } = render(<CampConsentSummary campId="1" isAdmin />);
    await waitFor(() => expect(campApi.consentSummary).toHaveBeenCalledWith('1'));
    expect(container.textContent).toBe('');
  });

  it('shows counts and the shared-phone check, but no patient details, to other staff', async () => {
    answer({ enabled: true, campConsent: doctor, patients: counts });
    render(<CampConsentSummary campId="1" />);
    expect(await screen.findByText(/Dr Rao: agreed by code/)).toBeTruthy();
    expect(screen.getByText(/2 of 3 complete/)).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/used for 3 patients/);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a yearly consent, warns when the doctor was not told, and lets an Admin stop it', async () => {
    const used = { ...doctor, status: 'on_record', delivery: 'failed', yearly: true, fromCampId: 'CON-0', agreedOn: '10-01-2026', validTill: '10-01-2027' };
    const none = { ...counts, total: 0, mostOnOnePhone: 0 };
    answer({ enabled: true, campConsent: used, patients: none });
    const stop = vi.spyOn(campApi, 'stopYearlyConsent').mockResolvedValue({ data: { enabled: true, campConsent: { ...used, yearly: false }, patients: none } });
    render(<CampConsentSummary campId="1" isAdmin />);
    expect(await screen.findByText(/given on 10-01-2026 at camp CON-0, valid till 10-01-2027/)).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/doctor was not told/);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Stop yearly consent' }));
    expect(stop).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole('button', { name: 'Stop yearly consent' }).at(-1));
    expect(stop).toHaveBeenCalledWith('1');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop yearly consent' })).toBeNull());
  });

  it('loads patient details only when an Admin asks', async () => {
    answer({ enabled: true, campId: 'CON-1', campConsent: doctor, patients: counts });
    const load = vi.spyOn(campApi, 'campPatients').mockResolvedValue({ data: { data: [{
      id: 'p', serial: 1, age: 9, gender: 'Male', tests: [{ key: 't', label: 'T-score', value: '-1.2' }], report: { url: '/api/v1/files/signed?token=t' },
      consent: { role: 'patient', name: '', status: 'paper', paperReason: 'No phone', mobileMasked: '', familyPhone: true },
    }] } });
    render(<CampConsentSummary campId="1" isAdmin />);
    const button = await screen.findByRole('button', { name: 'Show patient details' });
    expect(load).not.toHaveBeenCalled();
    await userEvent.setup().click(button);
    expect(await screen.findByText('T-score: -1.2')).toBeTruthy();
    const download = vi.spyOn(campApi, 'downloadCampPatients').mockResolvedValue();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Download patient list' }));
    expect(download).toHaveBeenCalledWith('1', 'CON-1');
    expect(screen.getByText('signed paper form (No phone)')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View patient 1 test report' }).getAttribute('href')).toContain('/files/signed?token=t');
  });
});

it('Client Master keeps the Digital Consent switch through load and save', () => {
  expect(recordToForm({}).digitalConsent).toBe(false);
  expect(recordToForm({}).testReport).toBe('optional');
  expect(buildSectionPayload('program', recordToForm({ testReport: 'required' })).testReport).toBe('required');
  const form = recordToForm({ digitalConsent: true });
  expect(buildSectionPayload('program', form).digitalConsent).toBe(true);
  expect(buildSectionPayload('program', { ...form, digitalConsent: false }).digitalConsent).toBe(false);
});
