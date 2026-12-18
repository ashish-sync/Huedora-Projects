import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Button from '../../../components/ui/Button.jsx';
import PaginationBar from '../../../components/ui/PaginationBar.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { NAV } from '../../../shared/labels.js';
import { apiUrl } from '../../../shared/config.js';
import { CAMP_PATH, campManageEditPath } from '../../../shared/moduleRoutes.js';
import { formatDate, formatTime, todayIso } from '../utils/dateFormat.js';
import { StdDateInput } from '../../../components/ui/StdDateTimeInputs.jsx';
import { monitoringApi } from '../campOpsApi.js';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, paginateClientRows } from '../constants/pagination.js';
import './monitoring.css';

const CM_MENU_WIDTH = 168;
const CM_MENU_GAP = 6;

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

function formatScheduled(value) {
  if (!value) return '—';
  const formatted = formatTime(value);
  return formatted || value;
}

function attendanceClass(status) {
  if (status === 'on_time') return 'cm-pill cm-pill--ok';
  if (status === 'awaiting') return 'cm-pill cm-pill--await';
  if (status === 'late') return 'cm-pill cm-pill--late';
  if (status === 'investigate') return 'cm-pill cm-pill--alert';
  return 'cm-pill cm-pill--muted';
}

function locationClass(status) {
  if (status === 'matched') return 'cm-loc cm-loc--ok';
  if (status === 'mismatch') return 'cm-loc cm-loc--bad';
  if (status === 'unavailable') return 'cm-loc cm-loc--warn';
  return 'cm-loc cm-loc--muted';
}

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
  if (row.locationStatus === 'pending') return '—';
  return row.locationLabel || '—';
}

function LocationPin({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" strokeLinejoin="round" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  );
}

function RowMenu({ row, onViewSelfie }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const editTo = row._id ? campManageEditPath(row._id) : CAMP_PATH.MANAGE;
  const hasSelfie = Boolean(row.inTimeSelfieUrl);

  const placeMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelHeight = panelRef.current?.offsetHeight || (hasSelfie ? 96 : 52);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelHeight + CM_MENU_GAP && rect.top > spaceBelow;
    const top = openUp
      ? Math.max(8, rect.top - panelHeight - CM_MENU_GAP)
      : Math.min(window.innerHeight - panelHeight - 8, rect.bottom + CM_MENU_GAP);
    const left = Math.min(
      window.innerWidth - CM_MENU_WIDTH - 8,
      Math.max(8, rect.right - CM_MENU_WIDTH),
    );
    setCoords({ top, left });
  }, [hasSelfie]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    placeMenu();
    const raf = window.requestAnimationFrame(() => placeMenu());
    const onReposition = () => placeMenu();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, placeMenu, hasSelfie]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      const target = event.target;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const menu = open
    ? createPortal(
        <div
          ref={panelRef}
          className="cm-row-menu__panel cm-row-menu__panel--portal"
          role="menu"
          style={{ top: coords.top, left: coords.left, width: CM_MENU_WIDTH }}
        >
          <Link
            to={editTo}
            className="cm-row-menu__item"
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            Open camp
          </Link>
          {hasSelfie ? (
            <button
              type="button"
              className="cm-row-menu__item"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onViewSelfie(resolveSelfieViewUrl(row.inTimeSelfieUrl));
              }}
            >
              View selfie
            </button>
          ) : null}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="cm-row-menu">
      <button
        ref={triggerRef}
        type="button"
        className="cm-row-menu__btn"
        aria-label={`Actions for ${row.campId || 'camp'}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="19" r="1.6" />
        </svg>
      </button>
      {menu}
    </div>
  );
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
            </div>
          </div>

          {error ? (
            <EmptyState title="Could not load monitoring" description={error} />
          ) : loading ? (
            <EmptyState
              title="Loading…"
              description={isTodayOnly ? 'Fetching today’s camp monitoring register.' : `Fetching camps for ${rangeLabel}.`}
            />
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
          {sortedRows.length === 0 ? (
            <EmptyState
              title={isTodayOnly ? 'No camps in today’s monitoring cohort' : `No camps for ${rangeLabel}`}
              description={isTodayOnly
                ? 'Same-day assigned camps (not cancelled) appear here once scheduled for IST today.'
                : 'Assigned camps (not cancelled) matching these filters appear here.'}
              action={(
                <Link to={CAMP_PATH.MANAGE} className="btn secondary">
                  Open {NAV.CAMP_MANAGE}
                </Link>
              )}
            />
          ) : (
            <div className="cm-table-wrap">
              <table className="cm-table">
                <thead>
                  <tr>
                    <th>Camp ID</th>
                    <th>Division / Client Code</th>
                    <th>HCW</th>
                    <th>Dr. Name / Time</th>
                    <th>Selfie Upload</th>
                    <th>Location</th>
                    <th>Attendance</th>
                    <th>Selfie</th>
                    <th className="cm-table__actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => {
                    const editTo = row._id ? campManageEditPath(row._id) : CAMP_PATH.MANAGE;
                    const selfieAt = row.selfieUploadedAt
                      ? (formatTime(row.selfieUploadedAt) || '—')
                      : '—';
                    const hasSelfie = Boolean(row.inTimeSelfieUrl || row.selfieStatus === 'uploaded');
                    const locText = locationDisplay(row);
                    const showLocPin = row.locationStatus === 'matched' || row.locationStatus === 'mismatch';
                    return (
                      <tr key={row._id || row.campId} className={row.attentionRequired ? 'is-attention' : ''}>
                        <td>
                          <Link to={editTo} className="cm-camp-link">
                            {row.campId || '—'}
                          </Link>
                        </td>
                        <td>
                          <div className="cm-program">
                            <span className="cm-program__name">{row.division || '—'}</span>
                            <span className="cm-program__division muted">{row.clientCode || '—'}</span>
                          </div>
                        </td>
                        <td>
                          <div className="cm-hcw__copy">
                            <span className="cm-hcw__name">{row.hcwName || '—'}</span>
                            {row.hcwCategory ? (
                              <span className="cm-hcw__role muted">{row.hcwCategory}</span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <div className="cm-hcw__copy">
                            <span className="cm-hcw__name">{row.doctorName || '—'}</span>
                            <span className="cm-hcw__role muted cm-mono">
                              {multiDay && row.campDate ? `${formatDate(row.campDate)} · ` : ''}
                              {formatScheduled(row.scheduledStartTime)}
                            </span>
                          </div>
                        </td>
                        <td>
                          {hasSelfie && selfieAt !== '—' ? (
                            <span className="cm-selfie-time">
                              <span className="cm-check" aria-hidden="true">✓</span>
                              {selfieAt}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          {locText === '—' ? (
                            <span className="muted">—</span>
                          ) : (
                            <span
                              className={locationClass(row.locationStatus)}
                              title={row.locationCheckedLater ? 'Checked against the clinic location added after the selfie was taken' : undefined}
                            >
                              {showLocPin ? <LocationPin className="cm-loc__pin" /> : null}
                              {locText}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={attendanceClass(row.attendanceStatus)}>
                            {row.attendanceLabel || '—'}
                          </span>
                        </td>
                        <td>
                          {row.inTimeSelfieUrl ? (
                            <button
                              type="button"
                              className="cm-thumb-btn"
                              onClick={() => setPreviewUrl(resolveSelfieViewUrl(row.inTimeSelfieUrl))}
                              aria-label={`View selfie for ${row.campId || 'camp'}`}
                            >
                              <img
                                src={resolveSelfieViewUrl(row.inTimeSelfieUrl)}
                                alt=""
                                className="cm-thumb"
                                loading="lazy"
                                decoding="async"
                              />
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td className="cm-table__actions">
                          <RowMenu row={row} onViewSelfie={setPreviewUrl} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {sortedRows.length > 0 ? (
            <PaginationBar
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              pages={pagination.pages}
              pageSizes={PAGE_SIZE_OPTIONS}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          ) : null}
            </>
          )}
      </section>

      {previewUrl ? (
        <div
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
