import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useFocusTrap from '../../components/ui/useFocusTrap.js';
import {
  Activity,
  AlertTriangle,
  Camera,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { apiUrl } from '../../shared/config.js';
import { clientOneApi } from './clientOneApi.js';
import { formatTime } from '../../shared/dateFormat.js';

const ATTENDANCE_OPTIONS = [
  { value: 'all', label: 'All attendance' },
  { value: 'on_time', label: 'On time' },
  { value: 'awaiting', label: 'Awaiting' },
  { value: 'late', label: 'Late' },
  { value: 'investigate', label: 'Investigate' },
];

const SELFIE_OPTIONS = [
  { value: 'all', label: 'All selfie status' },
  { value: 'uploaded', label: 'Uploaded' },
  { value: 'awaiting', label: 'Awaiting' },
  { value: 'missing', label: 'Missing' },
];

function resolveSelfieUrl(url = '') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:')) return raw;
  if (raw.startsWith('/api/') || raw.startsWith('/uploads')) return apiUrl(raw);
  return apiUrl(raw.startsWith('/') ? raw : `/${raw}`);
}

function formatScheduled(value) {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  return raw;
}

function formatSelfieTime(value) {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  try {
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return formatTime(d) || raw;
  } catch {
    return raw;
  }
}

function attendanceClass(status) {
  if (status === 'on_time') return 'c1-ci-pill c1-ci-pill--ok';
  if (status === 'awaiting') return 'c1-ci-pill c1-ci-pill--await';
  if (status === 'late') return 'c1-ci-pill c1-ci-pill--late';
  if (status === 'investigate') return 'c1-ci-pill c1-ci-pill--alert';
  return 'c1-ci-pill c1-ci-pill--muted';
}

function locationClass(status) {
  if (status === 'matched') return 'c1-ci-loc c1-ci-loc--ok';
  if (status === 'mismatch') return 'c1-ci-loc c1-ci-loc--bad';
  if (status === 'unavailable') return 'c1-ci-loc c1-ci-loc--warn';
  return 'c1-ci-loc c1-ci-loc--muted';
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

export default function ClientOneClinicInsights() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [scopeMode, setScopeMode] = useState('programme');
  const [previewUrl, setPreviewUrl] = useState('');
  const previewPanelRef = useRef(null);
  // Focus inside also makes the preview's own Escape handler work
  useFocusTrap(previewPanelRef, Boolean(previewUrl), { preferField: false });
  const [filters, setFilters] = useState({
    city: '',
    hcw: '',
    attendance: 'all',
    selfie: 'all',
  });
  const [applied, setApplied] = useState(filters);

  const load = useCallback(async (nextFilters = applied) => {
    setLoading(true);
    setError('');
    try {
      const data = await clientOneApi.clinicInsightsToday({
        city: nextFilters.city,
        hcw: nextFilters.hcw,
        attendance: nextFilters.attendance,
        selfie: nextFilters.selfie,
      });
      setDateLabel(data?.date || '');
      setSummary(data?.summary || null);
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setScopeMode(data?.scope?.mode || 'programme');
    } catch (err) {
      setError(err?.message || 'Could not load Clinic Insights');
      setRows([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => {
    load(applied);
  }, [applied, load]);

  const stats = useMemo(() => ([
    {
      key: 'total',
      label: 'Today’s clinics',
      value: summary?.total ?? 0,
      tone: 'neutral',
    },
    {
      key: 'selfies',
      label: 'Selfies uploaded',
      value: summary?.selfiesUploaded ?? 0,
      tone: 'ok',
    },
    {
      key: 'awaiting',
      label: 'Awaiting upload',
      value: summary?.awaitingUpload ?? 0,
      tone: 'await',
    },
    {
      key: 'attention',
      label: 'Needs attention',
      value: summary?.attentionRequired ?? 0,
      tone: 'alert',
    },
  ]), [summary]);

  return (
    <section className="c1-ci" aria-label="Clinic Insights">
      <header className="c1-ci__head">
        <div className="c1-ci__head-copy">
          <h2 className="c1-ci__title">Clinic Insights</h2>
          <p className="c1-ci__subtitle">
            Same-day clinic monitoring for your programme
            {dateLabel ? ` · IST ${dateLabel}` : ''}
            {scopeMode === 'raised_by'
              ? ' · Showing clinics raised by you and your team'
              : ' · Showing all clinics in your programme'}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="compact"
          icon={<RefreshCw size={14} aria-hidden="true" />}
          disabled={loading}
          onClick={() => load(applied)}
        >
          Refresh
        </Button>
      </header>

      <div className="c1-ci__stats" role="list">
        {stats.map((stat) => (
          <div key={stat.key} className={`c1-ci-stat c1-ci-stat--${stat.tone}`} role="listitem">
            <span className="c1-ci-stat__label">{stat.label}</span>
            <strong className="c1-ci-stat__value">{stat.value}</strong>
          </div>
        ))}
      </div>

      <form
        className="c1-ci__filters"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({ ...filters });
        }}
      >
        <input
          className="c1-ci-filter"
          value={filters.city}
          onChange={(e) => setFilters((p) => ({ ...p, city: e.target.value }))}
          placeholder="City"
          aria-label="Filter by city"
        />
        <input
          className="c1-ci-filter"
          value={filters.hcw}
          onChange={(e) => setFilters((p) => ({ ...p, hcw: e.target.value }))}
          placeholder="Field executive"
          aria-label="Filter by field executive"
        />
        <select
          className="c1-ci-filter c1-ci-filter--select"
          value={filters.attendance}
          onChange={(e) => setFilters((p) => ({ ...p, attendance: e.target.value }))}
          aria-label="Filter by attendance"
        >
          {ATTENDANCE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          className="c1-ci-filter c1-ci-filter--select"
          value={filters.selfie}
          onChange={(e) => setFilters((p) => ({ ...p, selfie: e.target.value }))}
          aria-label="Filter by selfie status"
        >
          {SELFIE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <div className="c1-ci__filter-actions">
          <button
            type="button"
            className="c1-ci-link"
            onClick={() => {
              const reset = {
                city: '',
                hcw: '',
                attendance: 'all',
                selfie: 'all',
              };
              setFilters(reset);
              setApplied(reset);
            }}
          >
            Reset
          </button>
          <Button type="submit" size="compact">Apply</Button>
        </div>
      </form>

      {error ? (
        <p className="error-text" role="alert">{error}</p>
      ) : null}

      {loading ? (
        <div className="c1-ci__empty">
          <Activity size={18} aria-hidden="true" />
          <p>Loading today’s clinic insights…</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="c1-ci__empty">
          <AlertTriangle size={18} aria-hidden="true" />
          <p>No clinics in today’s monitoring view.</p>
          <span>
            Clinics appear here once they are scheduled for today with an assigned field executive.
          </span>
        </div>
      ) : (
        <div className="c1-ci-table-wrap">
          <table className="c1-ci-table" aria-label="Clinic insights register">
            <thead>
              <tr>
                <th>Clinic</th>
                <th>Place</th>
                <th>Field executive</th>
                <th>Scheduled</th>
                <th>Selfie</th>
                <th>Location</th>
                <th>Attendance</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const hasSelfie = Boolean(row.inTimeSelfieUrl || row.selfieStatus === 'uploaded');
                const locText = locationDisplay(row);
                return (
                  <tr
                    key={row.campId || `${row.city}-${row.scheduledStartTime}`}
                    className={row.attentionRequired ? 'is-attention' : undefined}
                  >
                    <td>
                      <div className="c1-ci-clinic">
                        <strong>{row.campId || '—'}</strong>
                        <span>{row.division || row.campName || '—'}</span>
                      </div>
                    </td>
                    <td>
                      <div className="c1-ci-place">
                        <span>{row.city || '—'}</span>
                        {row.state ? <span className="meta-text">{row.state}</span> : null}
                      </div>
                    </td>
                    <td>
                      <div className="c1-ci-hcw">
                        <span>{row.hcwName || '—'}</span>
                        {row.hcwCategory ? (
                          <span className="meta-text">{row.hcwCategory}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="c1-ci-mono">{formatScheduled(row.scheduledStartTime)}</td>
                    <td>
                      {hasSelfie ? (
                        <span className="c1-ci-selfie-time">
                          <Camera size={12} aria-hidden="true" />
                          {formatSelfieTime(row.selfieUploadedAt)}
                        </span>
                      ) : (
                        <span className="meta-text">
                          {row.selfieStatus === 'missing' ? 'Missing' : 'Awaiting'}
                        </span>
                      )}
                    </td>
                    <td>
                      {locText === '—' ? (
                        <span className="meta-text">—</span>
                      ) : (
                        <span className={locationClass(row.locationStatus)}>
                          {(row.locationStatus === 'matched' || row.locationStatus === 'mismatch')
                            ? <MapPin size={12} aria-hidden="true" />
                            : null}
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
                          className="c1-ci-thumb-btn"
                          onClick={() => setPreviewUrl(resolveSelfieUrl(row.inTimeSelfieUrl))}
                          aria-label={`View selfie for ${row.campId || 'clinic'}`}
                        >
                          <img
                            src={resolveSelfieUrl(row.inTimeSelfieUrl)}
                            alt=""
                            className="c1-ci-thumb"
                          />
                        </button>
                      ) : (
                        <span className="meta-text">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {previewUrl ? (
        <div
          ref={previewPanelRef}
          tabIndex={-1}
          className="c1-ci-preview"
          role="dialog"
          aria-modal="true"
          aria-label="Selfie preview"
          onClick={() => setPreviewUrl('')}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPreviewUrl('');
          }}
        >
          <div className="c1-ci-preview__panel" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="c1-ci-preview__close"
              aria-label="Close selfie preview"
              onClick={() => setPreviewUrl('')}
            >
              <X size={16} aria-hidden="true" />
            </button>
            <img src={previewUrl} alt="Field executive selfie" />
          </div>
        </div>
      ) : null}
    </section>
  );
}
