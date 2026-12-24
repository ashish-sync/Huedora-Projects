import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CampExecutePage from './CampExecutePage.jsx';
import { firstOpenStep } from './SixStepForm.jsx';
import CampConsentPage from '../consent/CampConsentPage.jsx';
import { campConsentApi, campExecuteApi } from './campExecuteApi.js';

vi.mock('./campExecuteApi.js', () => {
  const names = ['load', 'refreshConsents', 'uploadPatientReport', 'removePatientReport', 'uploadDocument', 'deleteDocument', 'submit', 'saveDraft', 'requestConsent', 'resendConsent', 'verifyConsent', 'paperConsent', 'addPatient', 'savePatientTests', 'removePatient'];
  return {
    campExecuteApi: Object.fromEntries(names.map((name) => [name, vi.fn()])),
    campConsentApi: { load: vi.fn(), answer: vi.fn(), withdraw: vi.fn() },
  };
});

const sent = { id: 'c1', role: 'doctor', name: 'Dr Rao', mobileMasked: '+91 98•••••670', status: 'sent', delivery: 'sent', codeLocked: false, paperReason: '' };
const patient = (extra = {}) => ({
  id: 'p1', serial: 1, age: 40, gender: 'Female', tests: [], tested: false, complete: false,
  consent: { ...sent, id: 'c2', role: 'patient', name: '' }, ...extra,
});
function context({ campConsent = null, patients = [], patientsScreened = '' } = {}) {
  return {
    invite: { locked: false },
    camp: { campId: 'C-1', campDate: '2026-12-23', startTime: '09:00', doctorName: 'Dr Rao', clinicLabel: 'City Clinic' },
    form: { inTime: '09:00', patientsScreened, productCount: '', consumablesUsed: [], executorGps: { latitude: 19, longitude: 72 } },
    documents: [{ docType: 'gps_selfie', fileId: 's', url: '/uploads/s.jpg' }],
    documentStatus: { gps_selfie: 'uploaded', doctor_form: 'required', patient_form: 'required' },
    consumableOptions: [],
    fieldConsent: {
      enabled: true, campConsent, patients, genders: ['Female', 'Male', 'Other'], paperReasons: ['No phone', 'No network'],
      testFields: [{ key: 'tscore', label: 'T-score', type: 'number', required: true, options: [] }],
    },
  };
}
const verified = { ...sent, status: 'verified' };

const done = patient({ tested: true, complete: true, consent: { ...verified, id: 'c2' }, tests: [{ key: 'tscore', label: 'T-score', value: '-1.2' }] });

async function open(data) {
  const user = userEvent.setup();
  campExecuteApi.load.mockResolvedValue(data);
  campExecuteApi.refreshConsents.mockResolvedValue(data);
  campExecuteApi.saveDraft.mockResolvedValue(data);
  render(<MemoryRouter initialEntries={['/e/tok']}><Routes><Route path="/e/:token" element={<CampExecutePage />} /></Routes></MemoryRouter>);
  await screen.findByRole('heading', { level: 1 });
  return user;
}
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const button = (name) => screen.getByRole('button', { name });
const offline = () => Object.assign(new Error('No internet. Check your connection and try again.'), { code: 'OFFLINE' });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Six-step Activity Form', () => {
  it('starts at Reach, then asks for the selfie', async () => {
    const data = { ...context(), documents: [], documentStatus: {} };
    data.form.executorGps = null;
    const user = await open(data);
    expect(within(screen.getByRole('list', { name: 'Progress' })).getAllByRole('listitem').map((li) => li.textContent))
      .toEqual(['Reach', 'Selfie', 'Consent', 'Patients', 'Items', 'End']);
    expect(heading()).toBe('Reach');
    await user.click(button('I have reached'));
    expect(heading()).toBe('Selfie');
    // No camera in this test browser: the page says what to do.
    expect((await screen.findByRole('alert')).textContent).toMatch(/Allow camera and location/);
    expect(button('Try again')).toBeTruthy();
  });

  it('opens again at the first unfinished step', () => {
    const at = (selfieReady, data, productCount = '') => firstOpenStep({ selfieReady, fieldConsent: data.fieldConsent, productCount });
    expect(at(false, context())).toBe(1);
    expect(at(true, context())).toBe(3);
    expect(at(true, context({ campConsent: verified }))).toBe(4);
    expect(at(true, context({ campConsent: verified, patients: [patient()] }), 2)).toBe(4);
    expect(at(true, context({ campConsent: verified, patients: [done] }), 0)).toBe(4);
    expect(at(true, context({ campConsent: verified, patients: [done] }), 2)).toBe(6);
  });

  it('says what is missing, sends the link, and moves on when the code is right', async () => {
    const user = await open(context());
    expect(button('Enter the WhatsApp number').disabled).toBe(true);
    // The name comes from the camp; only Others needs one typed.
    expect(screen.getByRole('heading', { name: 'Dr Rao' })).toBeTruthy();
    expect(screen.queryByLabelText('Doctor’s name')).toBeNull();
    await user.click(button('Others'));
    expect(button('Enter the name').disabled).toBe(true);
    await user.type(screen.getByLabelText('Name'), 'Asha');
    fireEvent.change(screen.getByLabelText('WhatsApp number'), { target: { value: '9812345671' } });
    campExecuteApi.requestConsent.mockRejectedValueOnce(new Error('Try again'));
    await user.click(button('Send consent link'));
    expect(campExecuteApi.requestConsent).toHaveBeenLastCalledWith('tok', { role: 'fmr', name: 'Asha', mobile: '9812345671', paperReason: '' });
    await user.click(button('Doctor'));
    expect(screen.getByLabelText('WhatsApp number').value).toBe('');
    campExecuteApi.requestConsent.mockResolvedValue(context({ campConsent: sent }));
    fireEvent.change(screen.getByLabelText('WhatsApp number'), { target: { value: '+91 98123 45670' } });
    await user.click(button('Send consent link'));
    expect(campExecuteApi.requestConsent).toHaveBeenCalledWith('tok', { role: 'doctor', name: 'Dr Rao', mobile: '9812345670', paperReason: '' });

    campExecuteApi.verifyConsent.mockRejectedValueOnce(new Error('Wrong code.')).mockResolvedValueOnce(context({ campConsent: verified }));
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '111111' } });
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong code.');
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '222222' } });
    await waitFor(() => expect(heading()).toBe('Patients'));
  });

  it('shows a yearly consent instead of asking for a code', async () => {
    const user = await open(context());
    campExecuteApi.requestConsent.mockResolvedValue(context({ campConsent: { ...sent, status: 'on_record', agreedOn: '10-01-2026', validTill: '10-01-2027' } }));
    fireEvent.change(screen.getByLabelText('WhatsApp number'), { target: { value: '9812345670' } });
    await user.click(button('Send consent link'));
    expect(await screen.findByText(/Valid till 10-01-2027/)).toBeTruthy();
    expect(screen.queryByLabelText('6-digit code')).toBeNull();
    await user.click(button('Continue to Patients'));
    expect(heading()).toBe('Patients');
  });

  it('offers paper when WhatsApp fails, and another person after a refusal', async () => {
    const user = await open(context({ campConsent: { ...sent, delivery: 'failed' } }));
    expect(screen.getByRole('alert').textContent).toMatch(/not sent/);
    campExecuteApi.paperConsent.mockResolvedValue(context({ campConsent: { ...sent, status: 'paper', paperReason: 'No network' } }));
    await user.click(button('Use a signed paper form'));
    await user.click(button('No network'));
    expect(campExecuteApi.paperConsent).toHaveBeenCalledWith('tok', 'c1', 'No network');
    await waitFor(() => expect(heading()).toBe('Patients'));
    cleanup();
    await open(context({ campConsent: { ...sent, status: 'declined' } }));
    expect(screen.getByRole('group', { name: 'Who is giving consent?' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/did not agree/);
  });

  it('opens the tests only after consent, and takes a minus value', async () => {
    const user = await open(context({ campConsent: verified, patients: [patient()] }));
    expect(button('Finish patient 1').disabled).toBe(true);
    expect(screen.queryByLabelText('T-score')).toBeNull();
    campExecuteApi.verifyConsent.mockResolvedValue(context({ campConsent: verified, patients: [patient({ consent: { ...verified, id: 'c2' } })] }));
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
    expect(await screen.findByRole('button', { name: 'Add T-score' })).toBeTruthy();
    await user.click(button('T-score: minus value'));
    expect(button('Add T-score').disabled).toBe(true);
    await user.type(screen.getByLabelText('T-score'), '1.2');
    campExecuteApi.savePatientTests.mockResolvedValue(context({ campConsent: verified, patients: [done] }));
    await user.click(button('Save'));
    expect(campExecuteApi.savePatientTests).toHaveBeenCalledWith('tok', 'p1', { tscore: '-1.2' });
    expect(await screen.findByText('1 of 1 done')).toBeTruthy();
    expect(screen.getByText('T-score −1.2')).toBeTruthy();
  });

  it('asks for a guardian under 18, and confirms before removing a patient', async () => {
    const user = await open(context({ campConsent: verified, patients: [patient()] }));
    await user.click(button('Add patient'));
    await user.type(screen.getByLabelText('Age in years'), '9');
    expect(screen.getByLabelText('Parent or guardian’s WhatsApp number')).toBeTruthy();
    await user.click(button('Close'));
    await user.click(button('Remove patient 1'));
    expect(campExecuteApi.removePatient).not.toHaveBeenCalled();
    campExecuteApi.removePatient.mockResolvedValue(context({ campConsent: verified }));
    await user.click(button('Remove'));
    expect(campExecuteApi.removePatient).toHaveBeenCalledWith('tok', 'p1');
  });

  it('stays where the worker went when a slow save finishes', async () => {
    const user = await open(context({ campConsent: verified, patients: [done] }));
    await user.click(button('Edit patient 1 tests'));
    let finish;
    campExecuteApi.savePatientTests.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await user.click(button('Save, add next'));
    await user.click(button('Close'));
    finish(context({ campConsent: verified, patients: [done] }));
    await waitFor(() => expect(button('Continue to Items').disabled).toBe(false));
    expect(heading()).toBe('Patients');
  });

  it('adds a test report from the row, keeps it when the signal drops, and can remove the patient', async () => {
    const user = await open(context({ campConsent: verified, patients: [done] }));
    const file = new File(['x'], 'report.pdf', { type: 'application/pdf' });
    expect(button('Upload patient 1 test report')).toBeTruthy();
    campExecuteApi.uploadPatientReport.mockRejectedValueOnce(offline());
    await user.upload(document.querySelector('input[type="file"]'), file);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Test report not sent yet/);
    expect(button('Send the report first').disabled).toBe(true);
    campExecuteApi.uploadPatientReport.mockResolvedValue(context({ campConsent: verified, patients: [{ ...done, report: { url: '/api/v1/files/signed?token=t' } }] }));
    fireEvent(window, new Event('online'));
    await user.click(await screen.findByRole('button', { name: 'Patient 1 test report added' }));
    expect(campExecuteApi.uploadPatientReport).toHaveBeenLastCalledWith('tok', 'p1', file);
    expect(screen.getByRole('link', { name: 'View report' }).getAttribute('href')).toContain('token=t');
    expect(button('Continue to Items').disabled).toBe(false);

    await user.click(button('Remove patient 1'));
    expect(campExecuteApi.removePatient).not.toHaveBeenCalled();
    campExecuteApi.removePatient.mockResolvedValue(context({ campConsent: verified }));
    await user.click(button('Remove'));
    expect(await screen.findByText('No patients yet')).toBeTruthy();
  });

  it('shows the allowed range and will not save a value outside it', async () => {
    const data = context({ campConsent: verified, patients: [done] });
    Object.assign(data.fieldConsent.testFields[0], { min: -10, max: 10 });
    const user = await open(data);
    await user.click(button('Edit patient 1 tests'));
    const input = screen.getByLabelText('T-score', { exact: true });
    expect(screen.getByText('Allowed: -10 to 10')).toBeTruthy();
    await user.clear(input);
    await user.type(input, '25');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(button('Check T-score').disabled).toBe(true);
    await user.clear(input);
    await user.type(input, '2.5');
    expect(button('Save').disabled).toBe(false);
  });

  it('follows the programme’s report rule', async () => {
    const needed = context({ campConsent: verified, patients: [{ ...done, complete: false }] });
    needed.fieldConsent.testReport = 'required';
    await open(needed);
    expect(screen.getByText('Test report needed')).toBeTruthy();
    expect(button('Add patient 1 report').disabled).toBe(true);
    cleanup();
    const off = context({ campConsent: verified, patients: [done] });
    off.fieldConsent.testReport = 'off';
    await open(off);
    expect(screen.queryByRole('button', { name: 'Upload patient 1 test report' })).toBeNull();
  });

  it('does not add a patient twice when only the reply was lost', async () => {
    const user = await open(context({ campConsent: verified }));
    await user.click(button('Add patient'));
    await user.type(screen.getByLabelText('Age in years'), '40');
    await user.click(button('Female'));
    await user.type(screen.getByLabelText('WhatsApp number'), '9812345670');
    campExecuteApi.addPatient.mockRejectedValue(offline());
    await user.click(button('Send consent link'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/No internet/);
    expect(screen.getByLabelText('WhatsApp number').value).toBe('9812345670');
    campExecuteApi.refreshConsents.mockResolvedValue(context({ campConsent: verified, patients: [patient()] }));
    await user.click(button('Send consent link'));
    expect(await screen.findByText('Patient 1: 40, Female')).toBeTruthy();
    expect(campExecuteApi.addPatient).toHaveBeenCalledTimes(1);
  });

  it('saves items by itself, shows when they are not saved, and keeps them', async () => {
    const user = await open(context({ campConsent: verified, patients: [done] }));
    await user.click(button('Continue to Items'));
    expect(button('Enter the product count').disabled).toBe(true);
    expect(screen.queryByText('Consumables')).toBeNull();
    campExecuteApi.saveDraft.mockRejectedValue(offline());
    await user.type(screen.getByLabelText('Product count'), '4');
    expect(await screen.findByText('Not saved', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByLabelText('Product count').value).toBe('4');
    campExecuteApi.saveDraft.mockResolvedValue({});
    fireEvent(window, new Event('online'));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(campExecuteApi.saveDraft).toHaveBeenLastCalledWith('tok', { productCount: 4, consumablesUsed: [] });
    await user.click(button('Continue to End'));
    await waitFor(() => expect(heading()).toBe('End'));
    expect(button('Add the Doctor Form').disabled).toBe(true);
  });

  it('keeps a form that could not be sent and sends it again', async () => {
    const data = context({ campConsent: verified, patients: [done] });
    data.form.productCount = 4;
    const user = await open(data);
    expect(heading()).toBe('End');
    campExecuteApi.uploadDocument.mockRejectedValueOnce(offline());
    const file = new File(['x'], 'doctor.pdf', { type: 'application/pdf' });
    await user.upload(document.querySelector('input[type="file"]'), file);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Doctor Form not sent yet/);
    expect(campExecuteApi.saveDraft.mock.calls[0][1].productCount).toBe(4);
    campExecuteApi.uploadDocument.mockResolvedValue({ ...data, documents: [...data.documents, { docType: 'doctor_form', fileId: 'd' }] });
    await user.click(button('Send again'));
    expect(await screen.findByRole('button', { name: 'Remove Doctor Form' })).toBeTruthy();
    expect(button('Add the Patient Form').disabled).toBe(true);
  });

  it('lists only the mapped consumables and needs a value for each', async () => {
    const data = context({ campConsent: verified, patients: [done] });
    data.consumableOptions = [{ productId: 'gel', itemName: 'Gel', unit: 'ml', uomId: '' }];
    const user = await open(data);
    await user.click(button('Continue to Items'));
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
    await user.click(button('More: Gel used'));
    // A blank product count is left out, as the server would store it as 0.
    await waitFor(() => expect(campExecuteApi.saveDraft).toHaveBeenCalled(), { timeout: 3000 });
    expect(campExecuteApi.saveDraft.mock.calls[0][1]).toEqual({
      consumablesUsed: [{ productId: 'gel', itemName: 'Gel', unit: 'ml', uomId: '', quantityUsed: '1', wastage: '0' }],
    });
    await user.type(screen.getByLabelText('Product count'), '2');
    expect(button('Continue to End').disabled).toBe(false);
    await user.clear(screen.getByLabelText('Used (ml)'));
    expect(button('Enter Gel').disabled).toBe(true);
  });

  it('offers to load again when the link opens without a connection', async () => {
    campExecuteApi.load.mockRejectedValueOnce(offline());
    render(<MemoryRouter initialEntries={['/e/tok']}><Routes><Route path="/e/:token" element={<CampExecutePage />} /></Routes></MemoryRouter>);
    campExecuteApi.load.mockResolvedValue(context());
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(heading()).toBe('Consent'));
  });
});

describe('Consent page', () => {
  const data = {
    role: 'patient', name: '', status: 'sent', code: '', camp: { clinic: 'City Clinic', city: 'Pune', date: '23 Dec 2026', doctorName: 'Dr Rao' },
    text: { en: ['You agree to a health test at this camp.'], hi: ['जाँच'] },
  };
  const openPage = () => render(<MemoryRouter initialEntries={['/consent/t1']}><Routes><Route path="/consent/:token" element={<CampConsentPage />} /></Routes></MemoryRouter>);

  it('shows the wording in both languages and the code only after agreeing', async () => {
    const user = userEvent.setup();
    campConsentApi.load.mockResolvedValue(data);
    campConsentApi.answer.mockResolvedValue({ ...data, status: 'agreed', code: '482913' });
    openPage();
    expect(await screen.findByText('You agree to a health test at this camp.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(screen.getByText('जाँच')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'मैं सहमत हूँ' }));
    expect(await screen.findByText('482913')).toBeTruthy();
    expect(campConsentApi.answer).toHaveBeenCalledWith('t1', true);
  });

  it('tells the doctor which consent is used, and lets them say no', async () => {
    const user = userEvent.setup();
    const yearly = { company: 'Demo Pharma', agreedOn: '10-01-2026', validTill: '10-01-2027' };
    campConsentApi.load.mockResolvedValue({ ...data, role: 'doctor', status: 'on_record', yearly });
    campConsentApi.withdraw.mockResolvedValue({ ...data, role: 'doctor', status: 'declined', stopped: true });
    openPage();
    expect((await screen.findByRole('status')).textContent).toMatch(/consent you gave on 10-01-2026/);
    await user.click(screen.getByRole('button', { name: 'I do not agree to this camp' }));
    expect(campConsentApi.withdraw).toHaveBeenCalledWith('t1');
    expect(await screen.findByText(/You will be asked again before/)).toBeTruthy();
  });

  it('explains a link that no longer works', async () => {
    campConsentApi.load.mockRejectedValue(new Error('This consent link is not active.'));
    openPage();
    expect((await screen.findByRole('alert')).textContent).toMatch(/not active/);
  });
});
