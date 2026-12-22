import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudSun, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { EmptyState } from '../../components/ui/PageShell.jsx';
import { StdDateInput } from '../../components/ui/StdDateTimeInputs.jsx';
import { CAMP_PATH, campManageEditPath } from '../../shared/moduleRoutes.js';
import { formatDate, formatDateTime, formatTime } from '../../shared/dateFormat.js';
import { DEFAULT_PAGE_SIZE, paginateClientRows } from '../camps/constants/pagination.js';
import { campPager } from '../camps/utils/pager.js';
import { weatherApi } from './weatherApi.js';
import { RISK_FILTER_OPTIONS, RISK_LABEL, RISK_TONE, forecastLine, statusText } from './weatherDisplay.js';
import CampForecastDialog from './CampForecastDialog.jsx';
import '../camps/monitoring/monitoring.css';
import './weather.css';

const EMPTY_FILTERS = { q: '', risk: '', dateFrom: '', dateTo: '' };
/** Weather changes slowly: refresh every 15 minutes while the page is open. */
const POLL_MS = 15 * 60 * 1000;

const TILES = [
  { key: 'high', label: 'High risk', risk: 'high', tone: 'danger' },
  { key: 'moderate', label: 'Moderate', risk: 'moderate', tone: 'warn' },
  { key: 'clear', label: 'Clear or low', risk: '', tone: 'ok', sum: ['clear', 'low'] },
  { key: 'noForecast', label: 'No forecast yet', risk: 'none', tone: 'neutral' },
];

const campLink = (row) => (row._id ? campManageEditPath(row._id) : CAMP_PATH.MANAGE);

function riskCell(row, forecastDays) {
  const { level, risks = [] } = row.weather || {};
  if (level) {
    const reasons = risks.filter((r) => r.level !== 'low' || level === 'low').map((r) => r.label);
    return (
      <span className="ww-risk-cell">
        <CellStatus tone={RISK_TONE[level]}>{RISK_LABEL[level]}</CellStatus>
        {reasons.length ? <span className="ww-risk-cell__why">{reasons.slice(0, 3).join(', ')}</span> : null}
      </span>
    );
  }
  const status = statusText(row.weather, forecastDays);
  return (
    <span className="ww-risk-cell" title={status.hint}>
      <CellStatus tone="neutral">{status.label}</CellStatus>
      <span className="ww-risk-cell__why">{status.hint}</span>
    </span>
  );
}

function columns(forecastDays) {
  return [
    {
      key: 'camp',
      label: 'Camp',
      width: '13%',
      render: (row) => {
        const time = formatTime(row.startTime) || row.startTime || '';
        return (
          <CellText strong sub={[formatDate(row.campDate), time].filter(Boolean).join(' · ')}>
            <Link to={campLink(row)}>{row.campId || '-'}</Link>
          </CellText>
        );
      },
    },
    {
      key: 'client',
      label: 'Client / Programme',
      width: '17%',
      render: (row) => <CellText sub={[row.programName, row.campaignName].filter(Boolean).join(' · ')}>{row.clientName || '-'}</CellText>,
    },
    {
      key: 'place',
      label: 'Place',
      width: '16%',
      render: (row) => <CellText sub={row.venue}>{[row.city, row.state].filter(Boolean).join(', ') || '-'}</CellText>,
    },
    {
      key: 'hcw',
      label: 'HCW',
      width: '13%',
      render: (row) => <CellText sub={row.hcwName ? '' : row.assignmentStatus}>{row.hcwName || '-'}</CellText>,
    },
    {
      key: 'forecast',
      label: 'Forecast',
      width: '18%',
      render: (row) => {
        const summary = row.weather?.summary;
        if (!summary) return '-';
        return (
          <span className="ww-forecast-cell">
            {summary.icon ? <img src={summary.icon} alt="" width="28" height="28" loading="lazy" /> : null}
            <CellText sub={forecastLine(summary)}>{summary.conditionText || '-'}</CellText>
          </span>
        );
      },
    },
    { key: 'risk', label: 'Weather risk', render: (row) => riskCell(row, forecastDays) },
  ];
}

function toParams(filters) {
  return {
    q: filters.q,
    risk: filters.risk,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };
}

/**
 * Weather Watch: upcoming camps with their forecast and weather risk, worst first.
 */
export default function WeatherWatchPanel() {
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openCamp, setOpenCamp] = useState(null);
  const [loadedAt, setLoadedAt] = useState('');
  const abortRef = useRef(null);
  const retriedRef = useRef(false);

  const load = useCallback(async (filters, { silent = false } = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await weatherApi.watch(toParams(filters), { signal: controller.signal });
      if (controller.signal.aborted) return;
      setData(res?.data || null);
      setLoadedAt(new Date().toISOString());
      setError('');
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'AbortError') return;
      if (!silent) setError(err?.message || 'Could not load Weather Watch');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    retriedRef.current = false;
    load(applied);
  }, [applied, load]);

  useEffect(() => {
    const timer = window.setInterval(() => load(applied, { silent: true }), POLL_MS);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [applied, load]);

  // Forecasts still loading on the server: look again once, shortly.
  const stillLoading = useMemo(() => (data?.rows || []).some((r) => r.weather?.status === 'loading'), [data]);
  useEffect(() => {
    if (!stillLoading || retriedRef.current) return undefined;
    retriedRef.current = true;
    const timer = window.setTimeout(() => load(applied, { silent: true }), 12_000);
    return () => window.clearTimeout(timer);
  }, [stillLoading, applied, load]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const { rows: pageRows, pagination } = useMemo(() => paginateClientRows(rows, page, pageSize), [rows, page, pageSize]);
  const summary = data?.summary;
  const forecastDays = data?.forecastDays || 3;
  const window_ = data?.window;

  function update(key, value) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function apply(e) {
    e?.preventDefault?.();
    setApplied({ ...draft });
    setPage(1);
  }

  function reset() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }

  function pickTile(risk) {
    const next = { ...applied, risk };
    setDraft(next);
    setApplied(next);
    setPage(1);
  }

  if (data && data.configured === false) {
    return (
      <section className="weather-watch" aria-label="Weather Watch">
        <EmptyState
          icon={CloudSun}
          title="Weather forecasts are not set up"
          description="Add WEATHER_API_KEY to the server settings and restart the server. Weather Watch then shows the forecast and weather risk for every upcoming camp."
        />
      </section>
    );
  }

  const rangeLabel = data
    ? `${formatDate(data.dateFrom)}${data.dateTo && data.dateTo !== data.dateFrom ? ` to ${formatDate(data.dateTo)}` : ''}`
    : '';

  return (
    <section className="weather-watch" aria-label="Weather Watch">
      <form className="cm-filterbar" onSubmit={apply}>
        <div className="cm-filterbar__fields">
          <input
            className="cm-filter"
            type="search"
            value={draft.q}
            onChange={(e) => update('q', e.target.value)}
            placeholder="Camp ID, client, city or HCW"
            aria-label="Search camps"
          />
          <select
            className="cm-filter cm-filter--select"
            value={draft.risk}
            onChange={(e) => update('risk', e.target.value)}
            aria-label="Filter by weather risk"
          >
            {RISK_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <div className="cm-filter-dates" role="group" aria-label="Camp dates">
            <StdDateInput
              className="cm-filter-date"
              value={draft.dateFrom}
              min={window_?.from}
              max={draft.dateTo || undefined}
              onChange={(e) => update('dateFrom', e.target.value)}
              aria-label="From date"
            />
            <span className="cm-filter-dates__sep muted">to</span>
            <StdDateInput
              className="cm-filter-date"
              value={draft.dateTo}
              min={draft.dateFrom || window_?.from}
              onChange={(e) => update('dateTo', e.target.value)}
              aria-label="To date"
            />
          </div>
        </div>
        <div className="cm-filterbar__actions">
          <button type="button" className="cm-link-btn" onClick={reset}>Reset</button>
          <Button type="submit" variant="success" size="compact">Apply</Button>
        </div>
      </form>

      {summary ? (
        <div className="ww-tiles" role="group" aria-label="Camps by weather risk">
          {TILES.map((tile) => {
            const count = tile.sum ? tile.sum.reduce((n, k) => n + (summary[k] || 0), 0) : summary[tile.key] || 0;
            const active = applied.risk === tile.risk && tile.risk !== '';
            return (
              <button
                key={tile.key}
                type="button"
                className={`ww-tile ww-tile--${tile.tone}${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => pickTile(active ? '' : tile.risk)}
              >
                <span className="ww-tile__count">{count}</span>
                <span className="ww-tile__label">{tile.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <section className="cm-main" aria-label="Upcoming camps by weather risk">
        <div className="cm-main__head">
          <div>
            <h2 className="cm-main__title">
              Weather Watch
              <span className="cm-main__count">({rows.length})</span>
            </h2>
            <p className="cm-main__meta muted">
              {rangeLabel ? `Camps ${rangeLabel}` : 'Upcoming camps'}
              {window_ ? ` · forecasts cover ${formatDate(window_.from)} to ${formatDate(window_.to)}` : ''}
              {loadedAt ? ` · checked ${formatDateTime(loadedAt)}` : ''}
            </p>
          </div>
          <div className="cm-main__tools">
            <Button type="button" variant="secondary" size="compact" onClick={() => load(applied)} disabled={loading}>
              Refresh
            </Button>
          </div>
        </div>

        {data?.setupError ? <p className="cm-poll-warning" role="alert">{data.setupError}</p> : null}
        {data?.truncated ? (
          <p className="cm-poll-warning" role="status">Showing the first 1,000 camps only. Narrow the dates to see the rest.</p>
        ) : null}

        {error ? (
          <EmptyState title="Could not load Weather Watch" description={error} />
        ) : (
          <DataTable
            label="Upcoming camps"
            columns={columns(forecastDays)}
            rows={pageRows}
            rowKey={(row) => row._id || row.campId}
            loading={loading}
            minWidth={900}
            rowName={(row) => row.campId || ''}
            rowTone={(row) => (row.weather?.level === 'high' ? 'danger' : row.weather?.level === 'moderate' ? 'warn' : undefined)}
            actions={(row) => [
              { label: 'View forecast', icon: CloudSun, onClick: () => setOpenCamp(row) },
              { label: 'Open camp', icon: ExternalLink, to: campLink(row) },
            ]}
            empty={{
              icon: CloudSun,
              title: applied.risk || applied.q ? 'No camps match these filters' : 'No upcoming camps',
              description: applied.risk || applied.q
                ? 'Try another risk level or clear the search.'
                : 'Camps that are not cancelled appear here with their forecast.',
            }}
            pagination={campPager(rows.length ? pagination : null, pageSize, setPage, (next) => {
              setPageSize(next);
              setPage(1);
            })}
          />
        )}
        <p className="muted ww-credit">
          Forecasts by <a href="https://www.weatherapi.com/" target="_blank" rel="noreferrer">WeatherAPI.com</a>, refreshed every 3 hours.
        </p>
      </section>

      {openCamp ? (
        <CampForecastDialog
          campId={openCamp._id}
          campLabel={openCamp.campId}
          forecastDays={forecastDays}
          onClose={() => setOpenCamp(null)}
        />
      ) : null}
    </section>
  );
}
