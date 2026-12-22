import { api } from '../../shared/api.js';

function toQuery(params = {}) {
  const cleaned = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');
  const qs = new URLSearchParams(cleaned.map(([k, v]) => [k, String(v).trim()])).toString();
  return qs ? `?${qs}` : '';
}

/** Weather API (server: /api/v1/weather). Responses are `{ data }`. */
export const weatherApi = {
  /** Forecasts for the camps in a date range. */
  camps: (params, options) => api(`/weather/camps${toQuery(params)}`, options),
  camp: (id, options) => api(`/weather/camps/${encodeURIComponent(id)}`, options),
  /** Rounded to ~1 km here too, so a precise position never leaves the browser. */
  local: (lat, lng, options) =>
    api(`/weather/local${toQuery({ lat: Number(lat).toFixed(2), lng: Number(lng).toFixed(2) })}`, options),
};
