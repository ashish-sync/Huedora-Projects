import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Image } from 'lucide-react';
import useFocusTrap from '../../../components/ui/useFocusTrap.js';
import { Link } from 'react-router-dom';
import Button from '../../../components/ui/Button.jsx';
import DataTable, { CellStatus, CellText } from '../../../components/ui/DataTable.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { NAV } from '../../../shared/labels.js';
import { apiUrl } from '../../../shared/config.js';
import { CAMP_PATH, campManageEditPath } from '../../../shared/moduleRoutes.js';
import { formatDate, formatTime, todayIso } from '../utils/dateFormat.js';
import { StdDateInput } from '../../../components/ui/StdDateTimeInputs.jsx';
import { monitoringApi } from '../campOpsApi.js';
import { DEFAULT_PAGE_SIZE, paginateClientRows } from '../constants/pagination.js';
import { campPager } from '../utils/pager.js';
import MonitoringExportDialog from './MonitoringExportDialog.jsx';
import './monitoring.css';

/** Signed selfie paths must hit the API host (tylo.systems does not proxy /api). */
function resolveSelfieViewUrl(url = '') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:')) return raw;
  if (raw.startsWith('/api/') || raw.startsWith('/uploads')) return apiUrl(raw);
  return apiUrl(raw.startsWith('/') ? raw : `/${raw}`);
}

/** Default view: today (IST), every HCW, every status. */
function makeEmptyFilters() {
  const today = todayIso();
  return {
    hcw: '',
    location: 'all',
    dateFrom: today,
    dateTo: today,
    attendance: 'all',
    selfie: 'all',
  };
}

const MAX_RANGE_DAYS = 31;

const LOCATION_OPTIONS = [
  { value: 'all', label: 'All Locations' },
  { value: 'matched', label: 'Matched' },
  { value: 'mismatch', label: 'Mismatch' },
  { value: 'unavailable', label: 'GPS unavailable' },
  { value: 'no_selfie_gps', label: 'No GPS on selfie' },
  { value: 'pending', label: 'Pending (—)' },
];

const ATTENDANCE_OPTIONS = [
  { value: 'all', label: 'All Attendance' },
  { value: 'on_time', label: 'On Time' },
  { value: 'awaiting', label: 'Awaiting' },
  { value: 'late', label: 'Late' },
  { value: 'investigate', label: 'Investigate' },
];

const SELFIE_OPTIONS = [
  { value: 'all', label: 'All Selfie Status' },
  { value: 'uploaded', label: 'Uploaded' },
  { value: 'awaiting', label: 'Awaiting' },
  { value: 'missing', label: 'Missing' },
];

/** Live refresh every 2 minutes — keep light so Render free-tier is not hammered. */
const POLL_MS = 120_000;

function toApiParams(filters) {
  const params = {};
  if (filters.hcw.trim()) params.hcw = filters.hcw.trim();
  if (filters.location && filters.location !== 'all') params.location = filters.location;
  if (filters.dateFrom) params.dateFrom = filters.dateFrom;
  if (filters.dateTo) params.dateTo = filters.dateTo;
  if (filters.attendance && filters.attendance !== 'all') params.attendance = filters.attendance;
  if (filters.selfie && filters.selfie !== 'all') params.selfie = filters.selfie;
  return params;
}

/** The filters in use, in words; the dates are left out. */
function describeFilters(filters) {
  const chosen = (options, value) => (value === 'all' ? '' : options.find((o) => o.value === value)?.label);
  const named = [
    ['HCW', filters.hcw.trim()],
    ['Location', chosen(LOCATION_OPTIONS, filters.location)],
    ['Attendance', chosen(ATTENDANCE_OPTIONS, filters.attendance)],
    ['Selfie', chosen(SELFIE_OPTIONS, filters.selfie)],
  ];
  return named.filter(([, value]) => value).map(([name, value]) => `${name} ${value}`);
}

const ATTENDANCE_TONE = { on_time: 'ok', awaiting: 'info', late: 'warn', investigate: 'danger' };
const LOCATION_TONE = { matched: 'ok', mismatch: 'danger', unavailable: 'warn' };

function formatDistance(meters) {
  const value = Number(meters);
  if (!Number.isFinite(value)) return '';
  if (value >= 1000) return `${(value / 1000).toFixed(1)} km`;
  return `${Math.round(value)} m`;
}

function locationDisplay(row) {
  if (row.locationStatus === 'matched') {
    const dist = formatDistance(row.distanceMeters);
    return dist ? `Matched (${dist})` : 'Matched';
  }
  if (row.locationStatus === 'mismatch') {
    const dist = formatDistance(row.distanceMeters);
    return dist ? `Mismatch (${dist})` : 'Mismatch';
  }
  if (row.locationStatus === 'unavailable') return 'GPS unavailable';
  if (row.locationStatus === 'pending') return '';
  return row.locationLabel === '—' ? '' : row.locationLabel;
}

const campLink = (row) => (row._id ? campManageEditPath(row._id) : CAMP_PATH.MANAGE);

function monitoringColumns({ multiDay, onViewSelfie }) {
  return [
    {
      key: 'camp',
      label: 'Camp ID',
      width: '11%',
      render: (row) => (
        <CellText strong>
          <Link to={campLink(row)}>{row.campId || '-'}</Link>
        </CellText>
      ),
    },
    {
      key: 'division',
      label: 'Division / Client Code',
      width: '14%',
      render: (row) => <CellText sub={row.clientCode || '-'}>{row.division}</CellText>,
    },
    { key: 'hcw', label: 'HCW', width: '14%', render: (row) => <CellText sub={row.hcwCategory}>{row.hcwName}</CellText> },
    {
      key: 'doctor',
      label: 'Dr. Name / Time',
      width: '14%',
      render: (row) => {
        const time = formatTime(row.scheduledStartTime) || row.scheduledStartTime || '-';
        return <CellText sub={multiDay && row.campDate ? `${formatDate(row.campDate)} · ${time}` : time}>{row.doctorName}</CellText>;
      },
    },
    { key: 'uploaded', label: 'Selfie Upload', width: '10%', render: (row) => <CellText>{formatTime(row.selfieUploadedAt)}</CellText> },
    {
      key: 'location',
      label: 'Location',
      width: '14%',
      render: (row) => {
        const text = locationDisplay(row);
        if (!text) return '-';
        return (
          <CellStatus
            tone={LOCATION_TONE[row.locationStatus]}
            title={row.locationCheckedLater ? 'Checked against the clinic location added after the selfie was taken' : undefined}
          >
            {text}
          </CellStatus>
        );
      },
    },
    {
      key: 'attendance',
      label: 'Attendance',
      render: (row) => <CellStatus tone={ATTENDANCE_TONE[row.attendanceStatus]}>{row.attendanceLabel || '-'}</CellStatus>,
    },
    {
      key: 'selfie',
      label: 'Selfie',
      width: '7%',
      render: (row) =>
        row.inTimeSelfieUrl ? (
          <button
            type="button"
            className="cm-thumb-btn"
            onClick={() => onViewSelfie(row)}
            aria-label={`View selfie for ${row.campId || 'camp'}`}
          >
            <img src={resolveSelfieViewUrl(row.inTimeSelfieUrl)} alt="" className="cm-thumb" loading="lazy" decoding="async" />
          </button>
        ) : (
          '-'
        ),
    },
  ];
}

export default function CampMonitoringPage() {
  const [draftFilters, setDraftFilters] = useState(makeEmptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(makeEmptyFilters);
  const [range, setRange] = useState({ from: '', to: '', truncated: false });
  const [rangeError, setRangeError] = useState('');
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [dateLabel, setDateLabel] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const previewPanelRef = useRef(null);
  // Focus inside also makes the lightbox's own Escape handler work
  useFocusTrap(previewPanelRef, Boolean(previewUrl), { preferField: false });
  const [exporting, setExporting] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [pollError, setPollError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const loadSeqRef = useRef(0);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const load = useCallback(async (filters, { silent = false } = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    const seq = ++loadSeqRef.current;
    if (!silent) {
      setLoading(true);
      setError('');
      setPollError('');
    }
    try {
      const res = await monitoringApi.today(toApiParams(filters), { signal: controller.signal });
      if (controller.signal.aborted || seq !== loadSeqRef.current) return;
      const payload = res?.data?.data || res?.data || {};
      setRows(Array.isArray(payload.rows) ? payload.rows : []);
      setSummary(payload.summary || null);
      setDateLabel(payload.date || '');
      setRange({
        from: payload.dateFrom || payload.date || '',
        to: payload.dateTo || payload.dateFrom || payload.date || '',
        truncated: Boolean(payload.truncated),
      });
      setError('');
      setPollError('');
    } catch (err) {
      const aborted = controller.signal.aborted || err?.name === 'AbortError';
      if (aborted) {
        // A newer load or unmount aborted this call. A timeout on the live
        // request must surface, otherwise the page stays on "Loading…".
        if (mountedRef.current && abortRef.current === controller && seq === loadSeqRef.current) {
          const message = 'Camp monitoring took too long and was stopped so the rest of TYLO One can keep loading.';
          if (silent) setPollError(message);
          else {
            setError(message);
            setLoading(false);
          }
        }
        return;
      }
      if (seq !== loadSeqRef.current) return;
      const message = err?.message || 'Failed to load camp monitoring';
      if (silent) {
        // Keep last good rows — silent poll must not wipe the table on blips.
        setPollError(message);
      } else {
        setError(message);
        setRows([]);
        setSummary(null);
      }
    } finally {
      window.clearTimeout(timeout);
      if (!silent && seq === loadSeqRef.current && !controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(appliedFilters);
  }, [appliedFilters, load]);

  useEffect(() => () => {
    mountedRef.current = false;
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        timer = window.setTimeout(tick, POLL_MS);
        return;
      }
      await load(appliedFilters, { silent: true });
      if (!cancelled) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [appliedFilters, load]);

  const sortedRows = useMemo(() => {
    const next = [...rows];
    next.sort((a, b) => {
      const byDate = String(a.campDate || '').localeCompare(String(b.campDate || ''));
      const cmp = byDate || String(a.scheduledStartTime || '').localeCompare(String(b.scheduledStartTime || ''));
      return sortAsc ? cmp : -cmp;
    });
    return next;
  }, [rows, sortAsc]);

  // Live refresh keeps the current page; paginateClientRows clamps it if rows shrink.
  const { rows: pageRows, pagination } = useMemo(
    () => paginateClientRows(sortedRows, page, pageSize),
    [sortedRows, page, pageSize],
  );

  const totalCount = summary?.total ?? rows.length;
  const multiDay = Boolean(range.from && range.to && range.from !== range.to);
  const isTodayOnly = !multiDay && (!range.from || range.from === dateLabel);
  const rangeLabel = multiDay
    ? `${formatDate(range.from)} to ${formatDate(range.to)}`
    : formatDate(range.from || dateLabel);

  const viewSelfie = (row) => setPreviewUrl(resolveSelfieViewUrl(row.inTimeSelfieUrl));

  function updateDraft(key, value) {
    setDraftFilters((prev) => ({ ...prev, [key]: value }));
  }

  function handleApply(e) {
    e?.preventDefault?.();
    let { dateFrom, dateTo } = draftFilters;
    if (!dateFrom && !dateTo) dateFrom = dateTo = todayIso();
    if (!dateFrom) dateFrom = dateTo;
    if (!dateTo) dateTo = dateFrom;
    if (dateTo < dateFrom) [dateFrom, dateTo] = [dateTo, dateFrom];
    const span = Math.round((Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / 86400000) + 1;
    if (span > MAX_RANGE_DAYS) {
      setRangeError(`Pick a date range of up to ${MAX_RANGE_DAYS} days.`);
      return;
    }
    setRangeError('');
    const next = { ...draftFilters, dateFrom, dateTo };
    setDraftFilters(next);
    setAppliedFilters(next);
    setPage(1);
  }

  function handleReset() {
    setRangeError('');
    setDraftFilters(makeEmptyFilters());
    setAppliedFilters(makeEmptyFilters());
    setPage(1);
  }

  return (
    <div className="camp-monitoring">
      <form className="cm-filterbar" onSubmit={handleApply}>
        <div className="cm-filterbar__fields">
          <input
            className="cm-filter"
            value={draftFilters.hcw}
            onChange={(e) => updateDraft('hcw', e.target.value)}
            placeholder="HCW Name"
            aria-label="Filter by HCW name"
          />
          <select
            className="cm-filter cm-filter--select"
            value={draftFilters.location}
            onChange={(e) => updateDraft('location', e.target.value)}
            aria-label="Filter by location"
          >
            {LOCATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <div className="cm-filter-dates" role="group" aria-label="Date range">
            <StdDateInput
              className="cm-filter-date"
              value={draftFilters.dateFrom}
              max={draftFilters.dateTo || undefined}
              onChange={(e) => updateDraft('dateFrom', e.target.value)}
              aria-label="From date"
            />
            <span className="cm-filter-dates__sep muted">to</span>
            <StdDateInput
              className="cm-filter-date"
              value={draftFilters.dateTo}
              min={draftFilters.dateFrom || undefined}
              onChange={(e) => updateDraft('dateTo', e.target.value)}
              aria-label="To date"
            />
          </div>
          <select
            className="cm-filter cm-filter--select"
            value={draftFilters.attendance}
            onChange={(e) => updateDraft('attendance', e.target.value)}
            aria-label="Filter by attendance"
          >
            {ATTENDANCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <select
            className="cm-filter cm-filter--select"
            value={draftFilters.selfie}
            onChange={(e) => updateDraft('selfie', e.target.value)}
            aria-label="Filter by selfie status"
          >
            {SELFIE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="cm-filterbar__actions">
          <button type="button" className="cm-link-btn" onClick={handleReset}>
            Reset
          </button>
          <Button type="submit" variant="success" size="compact">Apply</Button>
        </div>
      </form>
      {rangeError ? <p className="cm-poll-warning" role="alert">{rangeError}</p> : null}

      <section className="cm-main" aria-label="Camp-wise monitoring">
          <div className="cm-main__head">
            <div>
              <h2 className="cm-main__title">
                Camp-wise Monitoring
                <span className="cm-main__count">({totalCount})</span>
              </h2>
              <p className="cm-main__meta muted">
                {rangeLabel ? `IST ${rangeLabel}` : 'Same-day IST'}
              </p>
            </div>
            <div className="cm-main__tools">
              <button
                type="button"
                className="cm-sort"
                onClick={() => {
                  setSortAsc((v) => !v);
                  setPage(1);
                }}
                aria-label="Toggle scheduled time sort"
              >
                Sort: {multiDay ? 'Date & Time' : 'Scheduled Time'} {sortAsc ? '↑' : '↓'}
              </button>
              <Button
                type="button"
                variant="secondary"
                size="compact"
                onClick={() => load(appliedFilters)}
                disabled={loading}
              >
                Refresh
              </Button>
              <Button type="button" variant="secondary" size="compact" onClick={() => setExporting(true)}>
                Export
              </Button>
            </div>
          </div>

          {error ? (
            <EmptyState title="Could not load monitoring" description={error} />
          ) : (
            <>
          {pollError ? (
            <p className="cm-poll-warning" role="status">
              Live refresh paused briefly: {pollError}
              {' '}
              <button type="button" className="cm-link-btn" onClick={() => load(appliedFilters, { silent: true })}>
                Retry
              </button>
            </p>
          ) : null}
          {range.truncated ? (
            <p className="cm-poll-warning" role="status">
              Showing the first 2,000 camps only. Narrow the date range to see the rest.
            </p>
          ) : null}
          <DataTable
            label="Camps"
            columns={monitoringColumns({ multiDay, onViewSelfie: viewSelfie })}
            rows={pageRows}
            rowKey={(row) => row._id || row.campId}
            loading={loading}
            minWidth={1040}
            rowName={(row) => row.campId || ''}
            rowTone={(row) => (row.attentionRequired ? 'warn' : undefined)}
            actions={(row) => [
              { label: 'Open camp', icon: ExternalLink, to: campLink(row) },
              row.inTimeSelfieUrl && { label: 'View selfie', icon: Image, onClick: () => viewSelfie(row) },
            ]}
            empty={{
              title: isTodayOnly ? 'No camps in today’s monitoring cohort' : `No camps for ${rangeLabel}`,
              description: isTodayOnly
                ? 'Same-day assigned camps (not cancelled) appear here once scheduled for IST today.'
                : 'Assigned camps (not cancelled) matching these filters appear here.',
              action: (
                <Link to={CAMP_PATH.MANAGE} className="btn secondary">
                  Open {NAV.CAMP_MANAGE}
                </Link>
              ),
            }}
            pagination={campPager(sortedRows.length ? pagination : null, pageSize, setPage, (next) => {
              setPageSize(next);
              setPage(1);
            })}
          />
            </>
          )}
      </section>

      {exporting ? (
        <MonitoringExportDialog
          filters={toApiParams(appliedFilters)}
          filterLabels={describeFilters(appliedFilters)}
          onClose={() => setExporting(false)}
        />
      ) : null}

      {previewUrl ? (
        <div
          ref={previewPanelRef}
          tabIndex={-1}
          className="cm-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="In selfie preview"
          onClick={() => setPreviewUrl('')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPreviewUrl('');
          }}
        >
          <div className="cm-lightbox__panel" onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt="In selfie" className="cm-lightbox__img" />
            <Button type="button" variant="secondary" size="compact" onClick={() => setPreviewUrl('')}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
