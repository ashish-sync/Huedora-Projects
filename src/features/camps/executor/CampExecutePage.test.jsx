import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CampExecutePage from './CampExecutePage.jsx';
import { campExecuteApi } from './campExecuteApi.js';
import { formatTime, normalizeTimeOfDay } from '../../../shared/dateFormat.js';
import { resolveCapturedInTime } from '../utils/resolveCapturedInTime.js';

vi.mock('./campExecuteApi.js', () => ({
  campExecuteApi: {
    load: vi.fn(),
    saveDraft: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDocument: vi.fn(),
    submit: vi.fn(),
  },
}));

vi.mock('./GpsSelfieCapture.jsx', () => ({
  GpsSelfieCapture: ({ open, onCapture }) => (open ? (
    <button
      type="button"
      onClick={() => onCapture(new File(['x'], 'selfie.jpg', { type: 'image/jpeg' }))}
    >
      Capture now
    </button>
  ) : null),
}));

vi.mock('../utils/prepareGpsSelfieForUpload.js', () => ({
  prepareGpsSelfieForUpload: vi.fn(async (file) => file),
}));

/** Instant whose Asia/Kolkata wall clock is the given HH:mm (formatTime is IST-locked). */
function istWallClockDate(year, monthIndex, day, hours, minutes) {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hours).padStart(2, '0');
  const mi = String(minutes).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:00+05:30`);
}

function makeContext({
  gpsUploaded = false,
  gpsOutUploaded = false,
  paperDocsUploaded = false,
  inTime = '',
  outTime = '',
  capturedAt,
  patientsScreened = '',
  productCount = '',
} = {}) {
  return {
    invite: { locked: false },
    camp: {
      campId: '26-10-0019',
      campDateLabel: 'Wednesday, 28 Oct 2026',
      campDate: '2026-12-01',
      startTime: '09:00',
      doctorName: 'Demo Doctor',
      clinicLabel: '12 MG Road, Pune',
    },
    form: {
      inTime,
      outTime,
      patientsScreened,
      productCount,
      consumablesUsed: [],
      executorGps: capturedAt ? { capturedAt, latitude: 19.15, longitude: 72.85 } : null,
      executorGpsOut: null,
    },
    documents: [
      ...(gpsUploaded ? [{
        docType: 'gps_selfie',
        fileName: 'selfie.webp',
        url: 'https://example.com/s.webp',
        fileId: 'f1',
      }] : []),
      ...(gpsOutUploaded ? [{
        docType: 'gps_selfie_out',
        fileName: 'selfie-out.webp',
        url: 'https://example.com/so.webp',
        fileId: 'f2',
      }] : []),
      ...(paperDocsUploaded ? [
        {
          docType: 'doctor_form',
          fileName: 'df.pdf',
          url: 'https://example.com/df.pdf',
          fileId: 'f3',
        },
        {
          docType: 'patient_form',
          fileName: 'pf.pdf',
          url: 'https://example.com/pf.pdf',
          fileId: 'f4',
        },
      ] : []),
    ],
    documentStatus: {
      doctor_form: paperDocsUploaded ? 'uploaded' : 'required',
      patient_form: paperDocsUploaded ? 'uploaded' : 'required',
      gps_selfie: gpsUploaded ? 'uploaded' : 'required',
      gps_selfie_out: gpsOutUploaded ? 'uploaded' : 'optional',
    },
    gps: { radiusMeters: 250 },
    consumableOptions: [],
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/camp-execute/tok']}>
      <Routes>
        <Route path="/camp-execute/:token" element={<CampExecutePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CampExecutePage activity form layout', () => {
  beforeEach(() => {
    campExecuteApi.load.mockReset();
    campExecuteApi.saveDraft.mockReset();
    campExecuteApi.uploadDocument.mockReset();
    campExecuteApi.deleteDocument.mockReset();
    campExecuteApi.submit.mockReset();
    campExecuteApi.saveDraft.mockImplementation(async (_token, body) => makeContext({
      gpsUploaded: true,
      inTime: body?.inTime || '',
      outTime: body?.outTime || '',
    }));
    campExecuteApi.deleteDocument.mockImplementation(async () => makeContext({ gpsUploaded: false }));
    Object.defineProperty(global.navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition(success) {
          success({ coords: { latitude: 19.1558, longitude: 72.8509, accuracy: 12 } });
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows GPS selfie on page 1 and not execution information', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext());
    renderPage();

    await screen.findByText('26-10-0019');
    expect(screen.getByRole('heading', { name: 'GPS Selfie' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Capture GPS Selfie' })).toBeTruthy();
    expect(screen.getByText(/Capture a live check-in photo/)).toBeTruthy();
    expect(screen.queryByText('Required')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Execution Information' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Consumables Used' })).toBeNull();
    expect(screen.queryByText('Doctor Form (DF)')).toBeNull();
    expect(screen.queryByText('Patient Form (PF)')).toBeNull();
  });

  it('shows a photo preview on page 1 after GPS capture, without duplicate status copy', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext({ gpsUploaded: true }));
    renderPage();

    await screen.findByText('26-10-0019');
    expect(screen.getByRole('img', { name: 'Check-in selfie' })).toBeTruthy();
    expect(screen.getByText('Captured')).toBeTruthy();
    expect(screen.queryByText(/GPS Selfie \(GS\) captured/)).toBeNull();
    expect(screen.queryByText(/Capture a live check-in photo/)).toBeNull();
    expect(screen.queryByText('selfie.webp')).toBeNull();
    expect(screen.queryByText(/Clinic GPS not set/)).toBeNull();
  });

  it('returns to Capture GPS Selfie after removing the check-in photo', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext({
      gpsUploaded: true,
      capturedAt: istWallClockDate(2026, 11, 8, 11, 27),
    }));
    renderPage();

    await screen.findByText('26-10-0019');
    expect(screen.getByRole('img', { name: 'Check-in selfie' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove GPS selfie' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Capture GPS Selfie' })).toBeTruthy();
    });
    expect(screen.queryByText('Captured')).toBeNull();
    expect(screen.queryByRole('img', { name: 'Check-in selfie' })).toBeNull();
    expect(campExecuteApi.deleteDocument).toHaveBeenCalledWith('tok', 'f1');
  });

  it('offers Capture again when a selfie exists without a usable preview URL', async () => {
    const ctx = makeContext({ gpsUploaded: true });
    ctx.documents = [{ docType: 'gps_selfie', fileName: 'selfie.webp', url: '', fileId: 'f1' }];
    campExecuteApi.load.mockResolvedValue(ctx);
    renderPage();

    await screen.findByText('26-10-0019');
    expect(screen.getByRole('button', { name: 'Capture GPS Selfie' })).toBeTruthy();
    expect(screen.queryByText('Captured')).toBeNull();
    expect(screen.queryByRole('img', { name: 'Check-in selfie' })).toBeNull();
  });

  it('requires GPS selfie before leaving page 1', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext());
    renderPage();

    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Capture the GPS Selfie before continuing')).toBeTruthy();
    expect(campExecuteApi.saveDraft).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'GPS Selfie' })).toBeTruthy();
  });

  it('shows execution information and consumables on page 2, without paper docs', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext({ gpsUploaded: true }));
    renderPage();

    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Execution Information' })).toBeTruthy();
    });
    expect(screen.queryByLabelText(/In Time/)).toBeNull();
    expect(screen.queryByLabelText(/Out Time/)).toBeNull();
    expect(screen.queryByText('Filled from GPS selfie')).toBeNull();
    expect(screen.getByLabelText(/Patients Screened/)).toBeTruthy();
    expect(screen.getByLabelText(/Product Count/)).toBeTruthy();
    expect(screen.queryByText('Doctor Form (DF)')).toBeNull();
    expect(screen.queryByText('Patient Form (PF)')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Upload Documents' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Consumables Used' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Consumables Used' }).checked).toBe(false);
    expect(screen.queryByText('Item name')).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Add another row' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'GPS Selfie' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Capture GPS Selfie' })).toBeNull();
  });

  it('opens consumable rows only after the Consumables Used checkbox is ticked', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext({ gpsUploaded: true }));
    renderPage();

    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const toggle = await screen.findByRole('checkbox', { name: 'Consumables Used' });
    expect(screen.queryByText('Item name')).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByText('Item name')).toBeTruthy();
    expect(screen.getByText('Used')).toBeTruthy();
    expect(screen.getByText('Wastage')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Add another row' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '+ Add another row' }));
    expect(screen.getAllByText('Item name')).toHaveLength(2);
  });

  it('moves upload documents onto page 3', async () => {
    campExecuteApi.load.mockResolvedValue(makeContext({ gpsUploaded: true }));
    renderPage();

    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('checkbox', { name: 'Consumables Used' });

    fireEvent.change(screen.getByLabelText(/Patients Screened/), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Product Count/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Upload Documents' })).toBeTruthy();
    });
    expect(screen.getByText('Doctor Form (DF)')).toBeTruthy();
    expect(screen.getByText('Patient Form (PF)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload Doctor Form (DF)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload Patient Form (PF)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'GPS Selfie' })).toBeTruthy();
    expect(screen.getByText(/This sets Out Time/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Capture GPS Selfie' })).toBeTruthy();
    expect(screen.queryByText('Required')).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Execution Information' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Consumables Used' })).toBeNull();
  });

  it('sets In Time from the GPS selfie capture clock', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // Pin an absolute IST wall clock — CI runners are UTC; formatTime is Asia/Kolkata.
    const capturedAt = istWallClockDate(2026, 9, 28, 9, 2);
    vi.setSystemTime(capturedAt);
    expect(normalizeTimeOfDay(formatTime(capturedAt))).toBe('09:02');
    const expected = '09:02';

    campExecuteApi.load.mockResolvedValue(makeContext());
    campExecuteApi.uploadDocument.mockImplementation(async (_token, payload) => makeContext({
      gpsUploaded: true,
      inTime: payload?.inTime || '',
    }));

    renderPage();
    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Capture GPS Selfie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capture now' }));

    await waitFor(() => {
      expect(campExecuteApi.uploadDocument).toHaveBeenCalled();
    });
    expect(campExecuteApi.saveDraft.mock.calls[0][1].inTime).toBe(expected);
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].docType).toBe('gps_selfie');
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].inTime).toBe(expected);
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].outTime).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Execution Information' })).toBeTruthy();
    });
    expect(screen.queryByLabelText(/In Time/)).toBeNull();
    expect(screen.queryByLabelText(/Out Time/)).toBeNull();
    expect(campExecuteApi.saveDraft.mock.calls.at(-1)[1].inTime).toBe(expected);
    expect(campExecuteApi.saveDraft.mock.calls.at(-1)[1].outTime).toBeUndefined();
  });

  it('floors early GPS In Time to camp start', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 09:02 IST wall clock must floor to camp start 10:00 after cutover — never 14:32.
    const capturedAt = istWallClockDate(2026, 9, 28, 9, 2);
    vi.setSystemTime(capturedAt);
    expect(normalizeTimeOfDay(formatTime(capturedAt))).toBe('09:02');
    expect(resolveCapturedInTime('09:02', '10:00', '2026-12-01')).toBe('10:00');
    // Camp starts after the phone clock → In Time must floor to start (not 09:02).
    const ctx = makeContext();
    ctx.camp.startTime = '10:00';
    ctx.camp.campDate = '2026-12-01';

    campExecuteApi.load.mockResolvedValue(ctx);
    campExecuteApi.uploadDocument.mockImplementation(async (_token, payload) => ({
      ...makeContext({ gpsUploaded: true, inTime: payload?.inTime || '' }),
      camp: { ...makeContext().camp, startTime: '10:00', campDate: '2026-12-01' },
    }));

    renderPage();
    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Capture GPS Selfie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capture now' }));

    await waitFor(() => {
      expect(campExecuteApi.uploadDocument).toHaveBeenCalled();
    });
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].inTime).toBe('10:00');
    expect(campExecuteApi.saveDraft.mock.calls[0][1].inTime).toBe('10:00');
  });


  it('saves In Time from an existing GPS selfie capture without showing the field', async () => {
    const capturedAt = '2026-10-28T09:02:00';
    const ctx = makeContext({
      gpsUploaded: true,
      capturedAt,
    });
    ctx.camp.startTime = '10:00';
    campExecuteApi.load.mockResolvedValue(ctx);

    renderPage();
    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Execution Information' })).toBeTruthy();
    });
    expect(screen.queryByLabelText(/In Time/)).toBeNull();
    // Existing capture before start is floored on hydrate for post-cutover camps.
    expect(campExecuteApi.saveDraft.mock.calls.at(-1)[1].inTime).toBe('10:00');
    expect(campExecuteApi.saveDraft.mock.calls.at(-1)[1].outTime).toBeUndefined();
  });

  it('sets Out Time from the page 3 GPS selfie capture clock', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const capturedAt = istWallClockDate(2026, 9, 28, 11, 5);
    vi.setSystemTime(capturedAt);
    const expected = normalizeTimeOfDay(formatTime(capturedAt));
    expect(expected).toBe('11:05');

    campExecuteApi.load.mockResolvedValue(makeContext({ gpsUploaded: true, inTime: '09:02' }));
    campExecuteApi.uploadDocument.mockImplementation(async (_token, payload) => makeContext({
      gpsUploaded: true,
      gpsOutUploaded: true,
      inTime: '09:02',
      outTime: payload?.outTime || '',
    }));

    renderPage();
    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('checkbox', { name: 'Consumables Used' });
    fireEvent.change(screen.getByLabelText(/Patients Screened/), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Product Count/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Upload Documents' });

    fireEvent.click(screen.getByRole('button', { name: 'Capture GPS Selfie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capture now' }));

    await waitFor(() => {
      expect(campExecuteApi.uploadDocument).toHaveBeenCalled();
    });
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].docType).toBe('gps_selfie_out');
    expect(campExecuteApi.uploadDocument.mock.calls[0][1].outTime).toBe(expected);
    expect(campExecuteApi.saveDraft.mock.calls.some((call) => call[1].outTime === expected)).toBe(true);
  });

  it('allows submit without GPS Selfie Out', async () => {
    const ready = makeContext({
      gpsUploaded: true,
      paperDocsUploaded: true,
      inTime: '09:02',
      patientsScreened: 0,
      productCount: 0,
    });
    campExecuteApi.load.mockResolvedValue(ready);
    campExecuteApi.saveDraft.mockResolvedValue(ready);
    campExecuteApi.submit.mockResolvedValue(ready);

    renderPage();
    await screen.findByText('26-10-0019');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('checkbox', { name: 'Consumables Used' });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Upload Documents' });

    expect(screen.getByRole('button', { name: 'View Doctor Form (DF)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View Patient Form (PF)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Doctor Form (DF)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove Patient Form (PF)' })).toBeTruthy();
    expect(screen.queryByText('df.pdf')).toBeNull();
    expect(screen.queryByText('pf.pdf')).toBeNull();

    const submit = screen.getByRole('button', { name: 'Submit' });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => {
      expect(campExecuteApi.submit).toHaveBeenCalled();
    });
  });

  it('tells the HCW a submitted form is locked, and opens it once staff reopen it', async () => {
    const locked = { ...makeContext(), invite: { locked: true } };
    campExecuteApi.load.mockResolvedValue(locked);
    renderPage();
    expect(await screen.findByText(/The GPS Selfie is missing. Ask your coordinator to reopen/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Capture GPS Selfie' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Check if it is open again' }));
    expect(await screen.findByText('Not reopened yet.')).toBeTruthy();

    campExecuteApi.load.mockResolvedValue({ ...makeContext(), invite: { locked: false, reopenReason: 'Selfie was missing.' } });
    // Coming back to the page is enough: the HCW does not need to press anything.
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText(/Selfie was missing/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Capture GPS Selfie' }).disabled).toBe(false);
  });

  it('asks nothing more of the HCW when staff closed the camp', async () => {
    campExecuteApi.load.mockResolvedValue({ ...makeContext(), invite: { locked: true, closed: true } });
    renderPage();
    expect(await screen.findByText(/closed this camp. Nothing more is needed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Check if it is open again' })).toBeNull();
  });
});
