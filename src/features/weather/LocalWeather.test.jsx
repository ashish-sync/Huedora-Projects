import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocalWeather from './LocalWeather.jsx';
import { weatherApi } from './weatherApi.js';

vi.mock('./weatherApi.js', () => ({ weatherApi: { local: vi.fn() } }));

const READY = {
  data: {
    configured: true,
    place: { name: 'Pune', region: 'Maharashtra' },
    current: { tempC: 24.3, feelsLikeC: 25, humidity: 48, aqi: 3, condition: { text: 'Partly cloudy', icon: '' } },
    today: { minTempC: 18, maxTempC: 31, chanceOfRain: 10 },
    fetchedAt: '2026-12-24T05:00:00Z',
  },
};

function mockBrowser({ permission = 'prompt', position = { coords: { latitude: 18.5204, longitude: 73.8567 } }, error = null } = {}) {
  const getCurrentPosition = vi.fn((ok, fail) => (error ? fail(error) : ok(position)));
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
  Object.defineProperty(navigator, 'permissions', {
    value: { query: vi.fn(async () => ({ state: permission })) },
    configurable: true,
  });
  return getCurrentPosition;
}

describe('LocalWeather', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('asks before using the location, then shows the weather', async () => {
    const user = userEvent.setup();
    const getPos = mockBrowser();
    weatherApi.local.mockResolvedValue(READY);
    render(<LocalWeather />);
    await user.click(await screen.findByRole('button', { name: 'Show local weather' }));
    expect(getPos).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('24°')).toBeTruthy();
    expect(screen.getByText('Partly cloudy')).toBeTruthy();
    expect(screen.getByText('Pune')).toBeTruthy();
    expect(screen.getByText('High 31°, low 18°')).toBeTruthy();
    expect(weatherApi.local).toHaveBeenCalledWith(18.5204, 73.8567);
    expect(window.localStorage.getItem('tylo.localWeather')).toBe('on');
  });

  it('loads by itself once location is allowed', async () => {
    mockBrowser({ permission: 'granted' });
    weatherApi.local.mockResolvedValue(READY);
    render(<LocalWeather />);
    expect(await screen.findByRole('group', { name: /Weather in Pune: 24 °C/ })).toBeTruthy();
  });

  it('stays out of the way when location is refused', async () => {
    const user = userEvent.setup();
    mockBrowser({ error: { code: 1 } });
    render(<LocalWeather />);
    await user.click(await screen.findByRole('button', { name: 'Show local weather' }));
    expect(screen.queryByRole('button', { name: 'Show local weather' })).toBeNull();
    expect(window.localStorage.getItem('tylo.localWeather')).toBe('off');
    expect(weatherApi.local).not.toHaveBeenCalled();
  });

  it('hides itself when the server has no weather key', async () => {
    mockBrowser({ permission: 'granted' });
    weatherApi.local.mockResolvedValue({ data: { configured: false } });
    const { container } = render(<LocalWeather />);
    await vi.waitFor(() => expect(weatherApi.local).toHaveBeenCalled());
    await vi.waitFor(() => expect(container.textContent).toBe(''));
  });
});
