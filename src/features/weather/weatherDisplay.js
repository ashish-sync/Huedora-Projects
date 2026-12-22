/** Labels and badge tones for Weather Watch. */

export const RISK_LABEL = {
  high: 'High risk',
  moderate: 'Moderate',
  low: 'Low',
  clear: 'Clear',
};

export const RISK_TONE = {
  high: 'danger',
  moderate: 'warn',
  low: 'info',
  clear: 'ok',
};

export const RISK_FILTER_OPTIONS = [
  { value: '', label: 'All risk levels' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'high', label: 'High risk' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'low', label: 'Low' },
  { value: 'clear', label: 'Clear' },
  { value: 'none', label: 'No forecast' },
];

/** What to show when a camp has no risk level yet. */
export function statusText(weather = {}, forecastDays = 3) {
  switch (weather.status) {
    case 'loading':
      return { label: 'Loading', hint: 'Forecast is loading; refresh in a moment' };
    case 'no_location':
      return { label: 'No location', hint: 'Add the camp address or map pin to forecast it' };
    case 'beyond_horizon':
      return { label: 'Not yet', hint: `Forecasts open ${forecastDays} days before the camp` };
    case 'location_not_found':
      return { label: 'Place not found', hint: 'WeatherAPI could not find this place; check the city or map pin' };
    case 'unavailable':
      return { label: 'Unavailable', hint: weather.message || 'The forecast could not be loaded' };
    default:
      return { label: '-', hint: '' };
  }
}

function round(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** "18–26 °C · 70% rain" */
export function forecastLine(summary) {
  if (!summary) return '';
  const lo = round(summary.minTempC);
  const hi = round(summary.maxTempC);
  const temp = lo != null && hi != null ? (lo === hi ? `${hi} °C` : `${lo}–${hi} °C`) : '';
  const rain = Number(summary.chanceOfRain) > 0 ? `${summary.chanceOfRain}% rain` : '';
  return [temp, rain].filter(Boolean).join(' · ');
}

const AQI_LABEL = { 1: 'Good', 2: 'Moderate', 3: 'Unhealthy for some', 4: 'Unhealthy', 5: 'Very unhealthy', 6: 'Hazardous' };

export function aqiLabel(index) {
  return AQI_LABEL[index] || '-';
}
