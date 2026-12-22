import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import WeatherWatchPanel from './WeatherWatchPanel.jsx';
import { weatherApi } from './weatherApi.js';

vi.mock('./weatherApi.js', () => ({
  weatherApi: { watch: vi.fn(), camp: vi.fn() },
}));

const stormy = {
  _id: 'c1',
  campId: 'CMP-101',
  campDate: '2026-12-25',
  startTime: '10:00',
  endTime: '13:00',
  clientName: 'Acme Pharma',
  programName: 'Screening',
  campaignName: 'BMD',
  city: 'Pune',
  state: 'Maharashtra',
  hcwName: 'Asha',
  location: { label: 'Pune, Maharashtra', source: 'map' },
  weather: {
    status: 'ok',
    level: 'high',
    risks: [{ type: 'thunderstorm', level: 'high', label: 'Thunderstorm', detail: 'Heavy rain with thunder around 11:00', advice: 'Keep devices indoors.' }],
    summary: { conditionText: 'Heavy rain with thunder', icon: '', minTempC: 22, maxTempC: 25, chanceOfRain: 95 },
  },
};

const later = {
  _id: 'c2',
  campId: 'CMP-102',
  campDate: '2026-12-29',
  startTime: '09:00',
  clientName: 'Beta Labs',
  city: 'Nashik',
  state: 'Maharashtra',
  weather: { status: 'beyond_horizon', level: null, risks: [], summary: null },
};

function payload(rows = [stormy, later]) {
  return {
    data: {
      configured: true,
      forecastDays: 3,
      window: { from: '2026-12-24', to: '2026-12-26' },
      dateFrom: '2026-12-24',
      dateTo: '2026-12-30',
      setupError: '',
      truncated: false,
      summary: { total: 2, high: 1, moderate: 0, low: 0, clear: 0, noForecast: 1 },
      rows,
    },
  };
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <WeatherWatchPanel />
    </MemoryRouter>,
  );
}

describe('WeatherWatchPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('lists camps with their risk, and explains camps not yet forecast', async () => {
    weatherApi.watch.mockResolvedValue(payload());
    renderPanel();
    expect(await screen.findByText('CMP-101')).toBeTruthy();
    const table = screen.getByRole('region', { name: 'Upcoming camps' });
    expect(within(table).getByText('High risk')).toBeTruthy();
    expect(within(table).getByText('Thunderstorm')).toBeTruthy();
    expect(within(table).getByText('22–25 °C · 95% rain')).toBeTruthy();
    expect(within(table).getByText('Not yet')).toBeTruthy();
    expect(within(table).getByText('Forecasts open 3 days before the camp')).toBeTruthy();
  });

  it('filters by risk from the summary tiles', async () => {
    const user = userEvent.setup();
    weatherApi.watch.mockResolvedValue(payload());
    renderPanel();
    await screen.findByText('CMP-101');
    await user.click(screen.getByRole('button', { name: /1\s*High risk/ }));
    await waitFor(() => expect(weatherApi.watch).toHaveBeenLastCalledWith(expect.objectContaining({ risk: 'high' }), expect.anything()));
  });

  it('opens the forecast with advice and the hourly table', async () => {
    const user = userEvent.setup();
    weatherApi.watch.mockResolvedValue(payload());
    weatherApi.camp.mockResolvedValue({
      data: {
        configured: true,
        forecastDays: 3,
        setupError: '',
        camp: {
          ...stormy,
          fetchedAt: '2026-12-24T04:00:00Z',
          weather: {
            ...stormy.weather,
            hours: [
              { time: '2026-12-25 09:00', hour: 9, tempC: 22, feelsLikeC: 23, chanceOfRain: 60, precipMm: 1, gustKph: 20, visKm: 8, aqi: 2, condition: { text: 'Patchy rain', icon: '' } },
              { time: '2026-12-25 10:00', hour: 10, tempC: 23, feelsLikeC: 24, chanceOfRain: 95, precipMm: 9, gustKph: 35, visKm: 4, aqi: 2, condition: { text: 'Heavy rain with thunder', icon: '' } },
            ],
          },
        },
      },
    });
    renderPanel();
    await screen.findByText('CMP-101');
    await user.click(screen.getByRole('button', { name: 'View forecast: CMP-101' }));
    const dialog = await screen.findByRole('dialog', { name: 'Weather for CMP-101' });
    expect(await within(dialog).findByText('Keep devices indoors.')).toBeTruthy();
    expect(within(dialog).getByRole('region', { name: 'Hourly forecast' })).toBeTruthy();
    expect(within(dialog).getByText('Patchy rain')).toBeTruthy();
    expect(weatherApi.camp).toHaveBeenCalledWith('c1', expect.anything());
  });

  it('says how to switch forecasts on when the server has no key', async () => {
    weatherApi.watch.mockResolvedValue({ data: { configured: false, rows: [], summary: null } });
    renderPanel();
    expect(await screen.findByText('Weather forecasts are not set up')).toBeTruthy();
    expect(screen.getByText(/WEATHER_API_KEY/)).toBeTruthy();
  });
});
