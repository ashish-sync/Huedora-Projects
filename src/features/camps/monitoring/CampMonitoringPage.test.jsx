import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CampMonitoringPage from './CampMonitoringPage.jsx';
import { readMonitoringFilters, writeMonitoringFilters } from './monitoringFilterStorage.js';

const todayMock = vi.fn();
const exportMock = vi.fn();
const forecastsMock = vi.fn();
const forecastMock = vi.fn();

vi.mock('../../weather/weatherApi.js', () => ({
  weatherApi: {
    camps: (...args) => forecastsMock(...args),
    camp: (...args) => forecastMock(...args),
  },
}));

const STORMY = {
  status: 'ok',
  level: 'high',
  risks: [{ type: 'thunderstorm', level: 'high', label: 'Thunderstorm', detail: 'Heavy rain around 11:00', advice: 'Keep devices indoors.' }],
  summary: { conditionText: 'Heavy rain with thunder', icon: '', minTempC: 22, maxTempC: 25, chanceOfRain: 95, precipMm: 9 },
};

vi.mock('../campOpsApi.js', () => ({
  monitoringApi: {
    today: (...args) => todayMock(...args),
    exportExcel: (...args) => exportMock(...args),
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <CampMonitoringPage />
    </MemoryRouter>,
  );
}

describe('CampMonitoringPage', () => {
  beforeEach(() => {
    todayMock.mockReset();
    forecastMock.mockReset();
    forecastsMock.mockReset();
    forecastsMock.mockResolvedValue({ data: { configured: true, forecastDays: 3, rows: [{ _id: 'c1', weather: STORMY }] } });
    todayMock.mockResolvedValue({
      data: {
        data: {
          date: '2026-12-07',
          summary: { total: 1, selfiesUploaded: 1, awaitingUpload: 0, attentionRequired: 1 },
          rows: [
            {
              _id: 'c1',
              campId: '26-12-0001',
              clientName: 'Acme',
              programName: 'Demo Screening Program',
              division: 'Screening',
              clientCode: 'ACME',
              city: 'Mumbai',
              hcwName: 'Anita',
              hcwCategory: 'Dietician',
              doctorName: 'Dr. Meera Shah',
              scheduledStartTime: '10:00',
              selfieUploadedAt: '2026-12-07T04:32:00.000Z',
              locationStatus: 'matched',
              locationLabel: 'Matched · 40 m',
              distanceMeters: 40,
              attendanceStatus: 'on_time',
              attendanceLabel: 'On Time',
              selfieStatus: 'uploaded',
              inTimeSelfieUrl: '',
              attentionRequired: false,
              exceptions: [],
            },
          ],
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    vi.useRealTimers();
  });

  it('renders camp-wise monitoring table', async () => {
    renderPage();
    expect(await screen.findByText('Camp-wise Monitoring')).toBeTruthy();
    expect(screen.getByRole('link', { name: '26-12-0001' }).getAttribute('href')).toBe('/camp-one/manage/c1/edit');
    expect(screen.getByText('Division / Client Code')).toBeTruthy();
    expect(screen.getByText('Screening')).toBeTruthy();
    expect(screen.getByText('ACME')).toBeTruthy();
    expect(screen.getByText('Anita')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Dr. Name / Time' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Scheduled' })).toBeNull();
    expect(screen.getByText('Dr. Meera Shah')).toBeTruthy();
    expect(screen.getByText('10:00 AM')).toBeTruthy();
    expect(screen.getByText('Matched (40 m)')).toBeTruthy();
    expect(screen.queryByText('Attention Required')).toBeNull();
  });

  it('shows the location result for camps geotagged after the selfie', async () => {
    const row = (await todayMock()).data.data.rows[0];
    todayMock.mockResolvedValue({
      data: { data: { date: '2026-12-07', summary: { total: 1 }, rows: [
        { ...row, locationStatus: 'matched', locationLabel: 'Matched · 45 m', distanceMeters: 45, locationCheckedLater: true },
      ] } },
    });
    renderPage();
    const loc = await screen.findByText('Matched (45 m)');
    expect(loc.closest('span').getAttribute('title')).toMatch(/added after the selfie/);
  });

  it('says when a selfie had no GPS instead of a dash', async () => {
    const row = (await todayMock()).data.data.rows[0];
    todayMock.mockResolvedValue({
      data: { data: { date: '2026-12-07', summary: { total: 1 }, rows: [
        { ...row, locationStatus: 'no_selfie_gps', locationLabel: 'No GPS on selfie', distanceMeters: null },
      ] } },
    });
    renderPage();
    expect(await screen.findByText('No GPS on selfie')).toBeTruthy();
  });

  it('shows each camp’s forecast in place of the actions menu and opens it on click', async () => {
    forecastMock.mockResolvedValue({
      data: {
        configured: true,
        forecastDays: 3,
        setupError: '',
        camp: {
          _id: 'c1',
          campId: '26-12-0001',
          campDate: '2026-12-07',
          location: { label: 'Mumbai', source: 'map' },
          weather: {
            ...STORMY,
            hours: [{ time: '2026-12-07 10:00', hour: 10, tempC: 23, feelsLikeC: 24, chanceOfRain: 95, precipMm: 9, gustKph: 35, visKm: 4, aqi: 2, condition: { text: 'Patchy rain', icon: '' } }],
          },
        },
      },
    });
    renderPage();
    const cell = await screen.findByRole('button', { name: /Heavy rain with thunder.*view forecast for 26-12-0001/ });
    expect(cell.textContent).toContain('22–25 °C · 95% rain, 9 mm/h');
    expect([...cell.querySelectorAll('.ww-alert')].map((el) => el.textContent)).toEqual(['95% rain', '9 mm/h']);
    expect(cell.textContent).toContain('High risk');
    expect(screen.getByRole('columnheader', { name: 'Forecast' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();

    fireEvent.click(cell);
    const dialog = await screen.findByRole('dialog', { name: 'Weather for 26-12-0001' });
    expect(await within(dialog).findByText('Keep devices indoors.')).toBeTruthy();
    expect(within(dialog).getByText('Patchy rain')).toBeTruthy();
    expect(forecastMock).toHaveBeenCalledWith('c1', expect.anything());
  });

  it('keeps the camp list when forecasts fail or are not set up', async () => {
    forecastsMock.mockRejectedValueOnce(new Error('down'));
    renderPage();
    expect(await screen.findByText('26-12-0001')).toBeTruthy();
    expect(await screen.findByText('Unavailable')).toBeTruthy();
    cleanup();

    forecastsMock.mockResolvedValueOnce({ data: { configured: false, rows: [] } });
    renderPage();
    expect(await screen.findByText('Not set up')).toBeTruthy();
  });

  it('does not ask for forecasts of past days', async () => {
    const row = (await todayMock()).data.data.rows[0];
    todayMock.mockResolvedValue({ data: { data: { date: '2026-12-07', summary: { total: 1 }, rows: [{ ...row, campDate: '2020-01-01' }] } } });
    renderPage();
    await screen.findByText('26-12-0001');
    await waitFor(() => expect(forecastsMock).toHaveBeenCalled());
    forecastsMock.mockClear();
    expect(screen.queryByRole('button', { name: /view forecast/ })).toBeNull();
    for (const [label, value] of [['From date', '01-01-2020'], ['To date', '01-01-2020']]) {
      const input = screen.getByLabelText(label);
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(todayMock).toHaveBeenLastCalledWith(expect.objectContaining({ dateTo: '2020-01-01' }), expect.anything()));
    expect(forecastsMock).not.toHaveBeenCalled();
  });

  it('switches between the table and a map of India with the same camps', async () => {
    const row = (await todayMock()).data.data.rows[0];
    todayMock.mockResolvedValue({
      data: { data: { date: '2026-12-07', summary: { total: 3 }, rows: [
        { ...row, state: 'Maharashtra' },
        { ...row, _id: 'c2', campId: '26-12-0002', city: 'Chennai', state: 'Tamil Nadu', hcwName: 'Meena', attendanceStatus: 'late', attendanceLabel: 'Late' },
        { ...row, _id: 'c3', campId: '26-12-0003', city: '', state: '', hcwName: 'Ravi' },
      ] } },
    });
    renderPage();
    await screen.findByText('26-12-0001');
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));

    const panel = await screen.findByRole('complementary', { name: 'Camps: All India' }, { timeout: 10000 });
    expect(screen.queryByRole('columnheader', { name: 'Camp ID' })).toBeNull();
    expect(within(panel).getByText('26-12-0003')).toBeTruthy();
    expect(within(panel).getByText(/1 camp not on the map/)).toBeTruthy();
    expect(within(panel).getByRole('button', { name: /view forecast for 26-12-0001/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tamil Nadu: 1 camp' }));
    const state = screen.getByRole('complementary', { name: 'Camps: Tamil Nadu' });
    expect(within(state).getByText('Meena')).toBeTruthy();
    expect(within(state).queryByText('Anita')).toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Chennai: 1 camp, Late/ }), { key: 'Enter' });
    expect(screen.getByRole('complementary', { name: 'Camps: Chennai' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(await screen.findByRole('columnheader', { name: 'Camp ID' })).toBeTruthy();
  });

  it('opens straight on the map from its link', async () => {
    render(
      <MemoryRouter initialEntries={['/sab-theek?view=map']}>
        <CampMonitoringPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('complementary', { name: 'Camps: All India' }, { timeout: 10000 })).toBeTruthy();
  });

  it('applies filter query params when Apply is clicked', async () => {
    renderPage();
    await screen.findByText('26-12-0001');

    expect(screen.queryByLabelText('Filter by client')).toBeNull();
    expect(screen.queryByLabelText('Filter by city')).toBeNull();
    fireEvent.change(screen.getByLabelText('Filter by HCW name'), { target: { value: 'Anita' } });
    fireEvent.change(screen.getByLabelText('Filter by location'), { target: { value: 'unavailable' } });
    fireEvent.change(screen.getByLabelText('Filter by attendance'), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(todayMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          hcw: 'Anita',
          location: 'unavailable',
          attendance: 'late',
          dateFrom: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          dateTo: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
  });

  it('keeps the applied filters when the page is opened again, until Reset', async () => {
    const reopen = async () => {
      cleanup();
      todayMock.mockClear();
      renderPage();
      await waitFor(() => expect(todayMock).toHaveBeenCalled());
      return todayMock.mock.calls[0][0];
    };
    renderPage();
    await screen.findByText('Anita');
    fireEvent.change(screen.getByDisplayValue('All Attendance'), { target: { value: 'late' } });
    fireEvent.change(screen.getByDisplayValue('All Locations'), { target: { value: 'mismatch' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await reopen()).toMatchObject({ attendance: 'late', location: 'mismatch' });
    expect(screen.getByDisplayValue('Late')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    const after = await reopen();
    expect(after.attendance).toBeUndefined();
    expect(after.location).toBeUndefined();
  });

  it('keeps chosen dates, but moves on with the day when it was today', async () => {
    const empty = { hcw: '', location: 'all', dateFrom: '2026-12-31', dateTo: '2026-12-31', attendance: 'all', selfie: 'all' };
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T06:00:00Z') });
    writeMonitoringFilters({ ...empty, hcw: 'Anita', dateFrom: '2026-12-30', dateTo: '2026-12-30' });
    expect(readMonitoringFilters(empty, {})).toMatchObject({ hcw: 'Anita', dateFrom: '2026-12-31', dateTo: '2026-12-31' });
    writeMonitoringFilters({ ...empty, dateFrom: '2026-12-20', dateTo: '2026-12-22' });
    expect(readMonitoringFilters(empty, {})).toMatchObject({ dateFrom: '2026-12-20', dateTo: '2026-12-22' });

    cleanup();
    render(<MemoryRouter initialEntries={['/?date=2026-12-25']}><CampMonitoringPage /></MemoryRouter>);
    await waitFor(() => expect(todayMock).toHaveBeenCalled());
    expect(todayMock.mock.calls[0][0]).toMatchObject({ dateFrom: '2026-12-25', dateTo: '2026-12-25' });
  });

  it('exports a date range of its own with the filters in use', async () => {
    exportMock.mockRejectedValueOnce(new Error('No camps found for these dates and filters')).mockResolvedValueOnce();
    renderPage();
    await screen.findByText('26-12-0001');
    fireEvent.change(screen.getByLabelText('Filter by HCW name'), { target: { value: 'Anita' } });
    fireEvent.change(screen.getByLabelText('Filter by attendance'), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Export' }));

    const dialog = screen.getByRole('dialog', { name: 'Export to Excel' });
    expect(dialog.textContent).toContain('HCW Anita, Attendance Late');
    const setDates = (from, to) => {
      for (const [label, value] of [['Export from date', from], ['Export to date', to]]) {
        const input = screen.getByLabelText(label);
        fireEvent.change(input, { target: { value } });
        fireEvent.blur(input);
      }
    };
    const download = () => fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));

    setDates('10-03-2026', '01-03-2026');
    download();
    expect(await screen.findByText(/on or after the From date/)).toBeTruthy();
    expect(exportMock).not.toHaveBeenCalled();

    setDates('01-01-2026', '31-03-2026');
    download();
    expect(await screen.findByText('No camps found for these dates and filters')).toBeTruthy();
    download();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(exportMock).toHaveBeenLastCalledWith(
      { hcw: 'Anita', attendance: 'late', dateFrom: '2026-01-01', dateTo: '2026-03-31' },
      'Sab Theek 01-01-2026 to 31-03-2026.xlsx',
    );
  });

  it('shows 20 camps per page with Camp One style pagination', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => {
      const n = String(i + 1).padStart(4, '0');
      return {
        _id: `c${i + 1}`,
        campId: `26-12-${n}`,
        scheduledStartTime: `${String(8 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}`,
        attendanceStatus: 'on_time',
        attendanceLabel: 'On Time',
        selfieStatus: 'uploaded',
        locationStatus: 'matched',
        exceptions: [],
      };
    });
    todayMock.mockResolvedValue({ data: { data: { date: '2026-12-07', summary: { total: 25 }, rows } } });
    renderPage();
    await screen.findByText('26-12-0001');

    expect(screen.getByText('26-12-0020')).toBeTruthy();
    expect(screen.queryByText('26-12-0021')).toBeNull();
    expect(screen.getByText(/Showing 1–20 of 25 records/)).toBeTruthy();
    expect(screen.getByLabelText('Records per page').value).toBe('20');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('26-12-0021')).toBeTruthy();
    expect(screen.queryByText('26-12-0001')).toBeNull();
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();
  });

  it('aborts the in-flight monitoring request when the page unmounts', async () => {
    let signal;
    todayMock.mockImplementation((_params, options) => new Promise((_resolve, reject) => {
      signal = options?.signal;
      const abort = () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      };
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort', abort, { once: true });
    }));
    const view = renderPage();
    await waitFor(() => expect(signal).toBeInstanceOf(AbortSignal));
    view.unmount();
    expect(signal.aborted).toBe(true);
  });
});
