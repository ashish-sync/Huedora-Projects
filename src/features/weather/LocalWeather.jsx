import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudSun, MapPin } from 'lucide-react';
import { formatDateTime } from '../../shared/dateFormat.js';
import { weatherApi } from './weatherApi.js';
import { aqiLabel } from './weatherDisplay.js';
import './localWeather.css';

/** Remembers only that the person said yes; their location is never stored. */
const CONSENT_KEY = 'tylo.localWeather';
const REFRESH_MS = 30 * 60 * 1000;

function round(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function readConsent() {
  try {
    return window.localStorage.getItem(CONSENT_KEY) || '';
  } catch {
    return '';
  }
}

function writeConsent(value) {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* private mode */
  }
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(Object.assign(new Error('unsupported'), { code: 0 }));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: REFRESH_MS,
      timeout: 10000,
    });
  });
}

/**
 * Weather where the person is, for the home page header. Asks for the browser's location
 * once (on a click); afterwards it loads by itself and refreshes every 30 minutes.
 */
export default function LocalWeather() {
  const [state, setState] = useState({ status: 'checking', data: null });
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    setState((prev) => ({ status: prev.data ? 'ready' : 'loading', data: prev.data }));
    try {
      const pos = await getPosition();
      const res = await weatherApi.local(pos.coords.latitude, pos.coords.longitude);
      if (!mountedRef.current) return;
      const data = res?.data || {};
      if (!data.configured || data.error || !data.current) {
        setState({ status: 'hidden', data: null });
        return;
      }
      writeConsent('on');
      setState({ status: 'ready', data });
    } catch (err) {
      if (!mountedRef.current) return;
      // Permission refused: stop asking on this browser.
      if (err?.code === 1) writeConsent('off');
      setState((prev) => (prev.data ? { status: 'ready', data: prev.data } : { status: err?.code === 1 ? 'hidden' : 'ask', data: null }));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    (async () => {
      const consent = readConsent();
      if (consent === 'off' || !navigator.geolocation) {
        setState({ status: 'hidden', data: null });
        return;
      }
      let granted = consent === 'on';
      if (!granted && navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' });
          granted = perm.state === 'granted';
          if (perm.state === 'denied') {
            if (!cancelled) setState({ status: 'hidden', data: null });
            return;
          }
        } catch {
          /* older browsers */
        }
      }
      if (cancelled) return;
      if (granted) load();
      else setState({ status: 'ask', data: null });
    })();
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [load]);

  useEffect(() => {
    if (state.status !== 'ready') return undefined;
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [state.status, load]);

  if (state.status === 'hidden' || state.status === 'checking') return null;

  if (state.status === 'ask') {
    return (
      <button type="button" className="local-weather local-weather--ask" onClick={load}>
        <CloudSun size={18} aria-hidden="true" />
        Show local weather
      </button>
    );
  }

  if (state.status === 'loading' || !state.data) {
    return (
      <div className="local-weather local-weather--loading" role="status">
        <CloudSun size={18} aria-hidden="true" />
        Getting weather…
      </div>
    );
  }

  const { current, today, place, fetchedAt } = state.data;
  const temp = round(current.tempC);
  const hi = round(today?.maxTempC);
  const lo = round(today?.minTempC);
  const details = [
    place?.name || 'Your area',
    hi != null && lo != null ? `high ${hi} °C, low ${lo} °C` : '',
    `Feels like ${round(current.feelsLikeC)} °C`,
    current.humidity != null ? `humidity ${current.humidity}%` : '',
    today?.chanceOfRain ? `${today.chanceOfRain}% chance of rain today` : '',
    current.aqi ? `air ${aqiLabel(current.aqi).toLowerCase()}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const title = `${details}. Updated ${formatDateTime(fetchedAt)}. Forecast by WeatherAPI.com`;

  return (
    <div
      className="local-weather"
      role="group"
      aria-label={`Weather in ${place?.name || 'your area'}: ${temp} °C, ${current.condition?.text || ''}`}
      title={title}
    >
      {current.condition?.icon ? (
        <img className="local-weather__icon" src={current.condition.icon} alt="" width="40" height="40" />
      ) : (
        <CloudSun className="local-weather__icon" size={32} aria-hidden="true" />
      )}
      <div className="local-weather__text">
        <div className="local-weather__now">
          <span className="local-weather__temp">{temp}°</span>
          <span className="local-weather__sky">{current.condition?.text}</span>
        </div>
        <div className="local-weather__meta">
          <MapPin size={12} aria-hidden="true" />
          <span>{place?.name || 'Your area'}</span>
          {hi != null && lo != null ? <span className="local-weather__range">H {hi}° · L {lo}°</span> : null}
        </div>
      </div>
    </div>
  );
}
