import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ModalShell from '../../components/ui/ModalShell.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { campManageEditPath } from '../../shared/moduleRoutes.js';
import { formatDate, formatDateTime, formatTime } from '../../shared/dateFormat.js';
import { weatherApi } from './weatherApi.js';
import { RISK_LABEL, RISK_TONE, aqiLabel, forecastLine, statusText } from './weatherDisplay.js';

function round(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : '-';
}

function visibility(km) {
  const n = Number(km);
  if (!Number.isFinite(n)) return '-';
  return n < 1 ? `${Math.round(n * 1000)} m` : `${round(n)} km`;
}

const HOUR_COLUMNS = [
  { key: 'time', label: 'Time', width: '12%', nowrap: true, render: (h) => <CellText strong>{formatTime(h.time.slice(11, 16))}</CellText> },
  {
    key: 'sky',
    label: 'Sky',
    width: '26%',
    render: (h) => (
      <span className="ww-sky">
        {h.condition?.icon ? <img src={h.condition.icon} alt="" width="24" height="24" /> : null}
        {h.condition?.text || '-'}
      </span>
    ),
  },
  { key: 'temp', label: 'Temp', render: (h) => <CellText sub={`feels ${round(h.feelsLikeC)} °C`}>{round(h.tempC)} °C</CellText> },
  { key: 'rain', label: 'Rain', render: (h) => <CellText sub={h.precipMm ? `${h.precipMm} mm` : ''}>{h.chanceOfRain}%</CellText> },
  { key: 'gust', label: 'Wind gusts', render: (h) => `${round(h.gustKph)} km/h` },
  { key: 'vis', label: 'Visibility', render: (h) => visibility(h.visKm) },
  { key: 'air', label: 'Air', render: (h) => aqiLabel(h.aqi) },
];

/** One camp's forecast: risks with advice, then the hours that cover its slot. */
export default function CampForecastDialog({ campId, campLabel, forecastDays = 3, onClose }) {
  const [state, setState] = useState({ loading: true, error: '', data: null });

  useEffect(() => {
    const controller = new AbortController();
    weatherApi
      .camp(campId, { signal: controller.signal })
      .then((res) => setState({ loading: false, error: '', data: res?.data || null }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState({ loading: false, error: err?.message || 'Could not load the forecast', data: null });
      });
    return () => controller.abort();
  }, [campId]);

  const camp = state.data?.camp;
  const weather = camp?.weather || {};
  const level = weather.level;
  const slot = [camp?.startTime && formatTime(camp.startTime), camp?.endTime && formatTime(camp.endTime)]
    .filter(Boolean)
    .join(' – ');
  const status = statusText(weather, state.data?.forecastDays || forecastDays);

  return (
    <ModalShell
      open
      onClose={onClose}
      title={`Weather for ${campLabel || 'this camp'}`}
      panelClassName="modal-card modal-card--lg ww-dialog"
    >
      {state.loading ? <p className="muted">Loading the forecast…</p> : null}
      {state.error ? <p className="ww-error" role="alert">{state.error}</p> : null}
      {state.data?.setupError ? <p className="ww-error" role="alert">{state.data.setupError}</p> : null}

      {camp ? (
        <div className="ww-dialog__body">
          <div className="ww-dialog__facts">
            <div>
              <span className="ww-dialog__label">Camp</span>
              <strong>{formatDate(camp.campDate)}{slot ? `, ${slot}` : ''}</strong>
            </div>
            <div>
              <span className="ww-dialog__label">Place</span>
              <strong>{camp.location?.label || '-'}</strong>
              {camp.location ? (
                <span className="muted ww-dialog__sub">
                  {camp.location.source === 'map' ? 'From the camp’s map pin' : 'From the camp’s city'}
                </span>
              ) : null}
            </div>
            <div>
              <span className="ww-dialog__label">Risk</span>
              {level ? (
                <CellStatus tone={RISK_TONE[level]}>{RISK_LABEL[level]}</CellStatus>
              ) : (
                <span title={status.hint}>{status.label}</span>
              )}
            </div>
            {weather.summary ? (
              <div>
                <span className="ww-dialog__label">During the camp</span>
                <strong>{weather.summary.conditionText || '-'}</strong>
                <span className="muted ww-dialog__sub">{forecastLine(weather.summary)}</span>
              </div>
            ) : null}
          </div>

          {!level && status.hint ? <p className="muted">{status.hint}.</p> : null}

          {weather.risks?.length ? (
            <section aria-label="Weather risks">
              <h3 className="ww-dialog__heading">What to plan for</h3>
              <ul className="ww-risks">
                {weather.risks.map((risk, i) => (
                  <li key={`${risk.type}-${i}`} className={`ww-risk ww-risk--${risk.level}`}>
                    <div className="ww-risk__head">
                      <CellStatus tone={RISK_TONE[risk.level]}>{risk.label}</CellStatus>
                      <span className="muted">{risk.detail}</span>
                    </div>
                    {risk.advice ? <p className="ww-risk__advice">{risk.advice}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : level === 'clear' ? (
            <p className="ww-clear">No weather problems expected during this camp.</p>
          ) : null}

          {weather.hours?.length ? (
            <section>
              <h3 className="ww-dialog__heading">Hour by hour</h3>
              <DataTable
                label="Hourly forecast"
                columns={HOUR_COLUMNS}
                rows={weather.hours}
                rowKey={(h) => h.time}
                minWidth={680}
                rowName={(h) => h.time.slice(11, 16)}
              />
            </section>
          ) : null}

          <p className="muted ww-credit">
            Forecast by{' '}
            <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer">WeatherAPI.com</a>
            {camp.fetchedAt ? `, updated ${formatDateTime(camp.fetchedAt)}` : ''}. The hour before the camp is included for travel.
          </p>
        </div>
      ) : null}

      <div className="modal-actions">
        {camp?._id ? (
          <Link to={campManageEditPath(camp._id)} className="btn secondary">Open camp</Link>
        ) : null}
        <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </ModalShell>
  );
}
