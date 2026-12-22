/** Labels and badge tones for camp forecasts. */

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
  const n = value == null ? NaN : Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** "18–26 °C" */
export function tempRange(summary) {
  const lo = round(summary?.minTempC);
  const hi = round(summary?.maxTempC);
  if (lo == null || hi == null) return '';
  return lo === hi ? `${hi} °C` : `${lo}–${hi} °C`;
}

/** Shown in red above these: chance of rain (%) and rainfall (mm in an hour). */
export const RAIN_CHANCE_LIMIT = 45;
export const RAINFALL_LIMIT_MM = 5;

export const isRainLikely = (chance) => Number(chance) > RAIN_CHANCE_LIMIT;
export const isHeavyRainfall = (mm) => Number(mm) > RAINFALL_LIMIT_MM;

const AQI_LABEL = { 1: 'Good', 2: 'Moderate', 3: 'Unhealthy for some', 4: 'Unhealthy', 5: 'Very unhealthy', 6: 'Hazardous' };

export function aqiLabel(index) {
  return AQI_LABEL[index] || '-';
}
