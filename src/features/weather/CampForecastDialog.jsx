import { useEffect, useId, useState } from 'react';
import { CircleCheck, CloudSun, Droplets, Eye, Leaf, TriangleAlert, Wind, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import ModalShell from '../../components/ui/ModalShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { CellStatus } from '../../components/ui/DataTable.jsx';
import { campManageEditPath } from '../../shared/moduleRoutes.js';
import { formatDate, formatDateTime, formatTime } from '../../shared/dateFormat.js';
import RainFigures from './RainFigures.jsx';
import { weatherApi } from './weatherApi.js';
import { RISK_LABEL, RISK_TONE, aqiLabel, statusText, tempRange } from './weatherDisplay.js';
import './weather.css';

function round(value) {
  const n = value == null ? NaN : Number(value);
  return Number.isFinite(n) ? Math.round(n) : '-';
}

function visibility(km) {
  const n = km == null ? NaN : Number(km);
  if (!Number.isFinite(n)) return '-';
  return n < 1 ? `${Math.round(n * 1000)} m` : `${Math.round(n)} km`;
}

const minutes = (time) => {
  const [h, m] = String(time || '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : null;
};

/** The hour before the camp is in the forecast for the journey there. */
function isTravelHour(hour, startTime) {
  const start = minutes(startTime);
  return start != null && minutes(hour.time.slice(11, 16)) + 60 <= start;
}

function lowestVisibility(hours = []) {
  const values = hours.map((h) => h.visKm).filter((v) => v != null).map(Number).filter(Number.isFinite);
  return values.length ? Math.min(...values) : null;
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div className="ww-metric">
      <dt><Icon size={16} aria-hidden="true" />{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function HourCard({ hour, travel }) {
  return (
    <li className={`ww-hour${travel ? ' ww-hour--travel' : ''}`}>
      <div className="ww-hour__head">
        <strong>{formatTime(hour.time.slice(11, 16))}</strong>
        {travel ? <span className="ww-hour__tag">Travel</span> : null}
      </div>
      <div className="ww-hour__sky">
        {hour.condition?.icon ? <img src={hour.condition.icon} alt="" width="40" height="40" /> : null}
        <div>
          <span className="ww-hour__temp">{round(hour.tempC)}°</span>
          <span className="ww-hour__feels">Feels {round(hour.feelsLikeC)}°</span>
        </div>
      </div>
      <span className="ww-hour__text">{hour.condition?.text || '-'}</span>
      <dl className="ww-hour__facts">
        <div><dt>Rain</dt><dd><RainFigures chance={hour.chanceOfRain} mm={hour.precipMm} /></dd></div>
        <div><dt>Gusts</dt><dd>{round(hour.gustKph)} km/h</dd></div>
        <div><dt>Visibility</dt><dd>{visibility(hour.visKm)}</dd></div>
        <div><dt>Air</dt><dd>{aqiLabel(hour.aqi)}</dd></div>
      </dl>
    </li>
  );
}

/** One camp's forecast: the answer first, then what to plan for, then hour by hour. */
export default function CampForecastDialog({ campId, campLabel, forecastDays = 3, onClose }) {
  const titleId = useId();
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
  const { level, summary } = weather;
  const risks = weather.risks || [];
  const hours = weather.hours || [];
  const campHours = hours.filter((h) => !isTravelHour(h, camp?.startTime));
  const slot = [camp?.startTime, camp?.endTime].filter(Boolean).map((t) => formatTime(t)).join(' – ');
  const status = statusText(weather, state.data?.forecastDays || forecastDays);
  const problem = state.error || state.data?.setupError || '';

  return (
    <ModalShell open onClose={onClose} labelledBy={titleId} panelClassName="modal-card modal-card--lg ww-dialog">
      <header className="ww-dialog__head">
        <div>
          <h2 id={titleId} className="ww-dialog__title">Weather for {campLabel || 'this camp'}</h2>
          {camp ? (
            <p className="ww-dialog__meta">
              <span>{formatDate(camp.campDate)}</span>
              {slot ? <span>{slot}</span> : null}
              {camp.location ? (
                <span title={camp.location.source === 'map' ? 'From the camp’s map pin' : 'From the camp’s city'}>
                  {camp.location.label}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        <button type="button" className="ww-dialog__close" onClick={onClose} aria-label="Close forecast">
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="ww-dialog__body" aria-busy={state.loading}>
        {state.loading ? <p className="ww-dialog__note">Loading the forecast…</p> : null}
        {problem ? <p className="ww-error" role="alert">{problem}</p> : null}
        {camp && !level && !problem ? (
          <div className="ww-empty">
            <CloudSun size={28} aria-hidden="true" />
            <strong>{status.label === '-' ? 'No forecast for this camp' : status.label}</strong>
            {status.hint ? <span>{status.hint}.</span> : null}
          </div>
        ) : null}

        {summary ? (
          <section className="ww-now" aria-label="During the camp">
            <div className="ww-now__main">
              {summary.icon ? <img src={summary.icon} alt="" width="64" height="64" /> : null}
              <div>
                <span className="ww-now__label">During the camp</span>
                <span className="ww-now__temp">{tempRange(summary) || '-'}</span>
                <span className="ww-now__sky">{summary.conditionText || '-'}</span>
              </div>
            </div>
            <dl className="ww-metrics">
              <Metric icon={Droplets} label="Rain" value={<RainFigures chance={summary.chanceOfRain} mm={summary.precipMm} />} />
              <Metric icon={Wind} label="Gusts" value={`${round(summary.gustKph)} km/h`} />
              <Metric icon={Eye} label="Visibility" value={visibility(lowestVisibility(campHours))} />
              <Metric icon={Leaf} label="Air" value={aqiLabel(summary.aqi)} />
            </dl>
          </section>
        ) : null}

        {risks.length ? (
          <section aria-label="Weather risks">
            <h3 className="ww-dialog__heading">What to plan for</h3>
            <ul className="ww-risks">
              {risks.map((risk, i) => (
                <li key={`${risk.type}-${i}`} className={`ww-risk ww-risk--${risk.level}`}>
                  <TriangleAlert size={18} aria-hidden="true" />
                  <div>
                    <div className="ww-risk__head">
                      <strong>{risk.label}</strong>
                      <CellStatus tone={RISK_TONE[risk.level]}>{RISK_LABEL[risk.level]}</CellStatus>
                    </div>
                    {risk.detail ? <p className="ww-risk__detail">{risk.detail}</p> : null}
                    {risk.advice ? <p className="ww-risk__advice">{risk.advice}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : level === 'clear' ? (
          <p className="ww-clear">
            <CircleCheck size={18} aria-hidden="true" />
            No weather problems expected during this camp.
          </p>
        ) : null}

        {hours.length ? (
          <section aria-label="Hourly forecast">
            <h3 className="ww-dialog__heading">Hour by hour</h3>
            <ul className="ww-hours">
              {hours.map((hour) => (
                <HourCard key={hour.time} hour={hour} travel={isTravelHour(hour, camp.startTime)} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <footer className="ww-dialog__foot">
        <p className="ww-credit">
          <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer">WeatherAPI.com</a>
          {camp?.fetchedAt ? ` · Updated ${formatDateTime(camp.fetchedAt)}` : ''}
        </p>
        <div className="ww-dialog__buttons">
          {camp?._id ? <Link to={campManageEditPath(camp._id)} className="btn secondary">Open camp</Link> : null}
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </footer>
    </ModalShell>
  );
}
