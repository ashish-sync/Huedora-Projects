import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Image, MapPinOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CellStatus } from '../../../components/ui/DataTable.jsx';
import { INDIA_MAP_ATTRIBUTION, INDIA_MAP_VIEW, INDIA_STATE_SHAPES } from '../../../shared/indiaStatesMap.js';
import { stateFrame } from '../../../shared/indiaMapView.js';
import { formatDate, formatTime } from '../utils/dateFormat.js';
import { ATTENDANCE_ORDER, STATE_BY_KEY, clusterCamps, placeCamp } from './campMapPlaces.js';
import './campMap.css';

const LEGEND = { investigate: 'Investigate', late: 'Late', awaiting: 'Awaiting', on_time: 'On Time' };
const TONE = { investigate: 'danger', late: 'warn', awaiting: 'info', on_time: 'ok' };
/** The panel lists this many camps at a time. */
const LIST_STEP = 30;
/** The dots drop in one after another only when the map opens; later ones appear at once. */
const INTRO_MS = 1000;

const plural = (n) => `${n} camp${n === 1 ? '' : 's'}`;

function onActivate(handler) {
  return (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handler();
  };
}

const CampCard = memo(function CampCard({ row, multiDay, campLink, renderForecast, onViewSelfie }) {
  const when = [multiDay ? formatDate(row.campDate) : '', formatTime(row.scheduledStartTime) || row.scheduledStartTime]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="cmap-card">
      <div className="cmap-card__top">
        <Link to={campLink(row)}>{row.campId || '-'}</Link>
        <span>{when || '-'}</span>
      </div>
      <strong className="cmap-card__hcw">{row.hcwName || '-'}</strong>
      <span className="cmap-card__sub">{[row.doctorName, row.city].filter(Boolean).join(' · ') || '-'}</span>
      <div className="cmap-card__tags">
        <CellStatus tone={TONE[row.attendanceStatus]}>{row.attendanceLabel || '-'}</CellStatus>
        {row.locationStatus === 'mismatch' ? <CellStatus tone="danger">Location mismatch</CellStatus> : null}
        {row.inTimeSelfieUrl ? (
          <button type="button" className="cmap-card__selfie" onClick={() => onViewSelfie(row)}>
            <Image size={14} aria-hidden="true" />
            Selfie
          </button>
        ) : null}
      </div>
      <div className="cmap-card__forecast">{renderForecast(row)}</div>
    </li>
  );
});

/** The state outlines: by far the heaviest part, so they redraw only when a count or the choice changes. */
const StateLayer = memo(function StateLayer({ byState, selectedKey, onPick }) {
  const most = Math.max(1, ...byState.values());
  return INDIA_STATE_SHAPES.map((shape) => {
    const count = byState.get(shape.key) || 0;
    const selected = selectedKey === shape.key;
    const classes = ['cmap__state'];
    if (count) classes.push('has-camps');
    if (selected) classes.push('is-selected');
    else if (selectedKey) classes.push('is-dimmed');
    return (
      <path
        key={shape.key}
        d={shape.d}
        className={classes.join(' ')}
        style={count ? { '--share': `${16 + Math.round((count / most) * 34)}%` } : undefined}
        {...(count
          ? {
              role: 'button',
              tabIndex: 0,
              'aria-pressed': selected,
              'aria-label': `${shape.name}: ${plural(count)}`,
              onClick: () => onPick(shape.key),
              onKeyDown: onActivate(() => onPick(shape.key)),
            }
          : { 'aria-hidden': true })}
      >
        <title>{count ? `${shape.name}: ${plural(count)}` : shape.name}</title>
      </path>
    );
  });
});

/**
 * The monitoring list on a map of India. States are shaded by their number of camps and zoom in
 * on click; a dot is one place, coloured by its most urgent camp. The panel lists the camps.
 */
function CampMapView({ rows, loading, emptyText, multiDay, campLink, renderForecast, onViewSelfie }) {
  const [stateKey, setStateKey] = useState('');
  const [spotKey, setSpotKey] = useState('');
  const [shown, setShown] = useState(LIST_STEP);
  const [intro, setIntro] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), INTRO_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const camps = useMemo(() => rows.map((row) => ({ row, place: placeCamp(row) })), [rows]);
  const placed = useMemo(() => camps.filter((c) => c.place), [camps]);
  const byState = useMemo(() => {
    const counts = new Map();
    for (const { place } of placed) counts.set(place.stateKey, (counts.get(place.stateKey) || 0) + 1);
    return counts;
  }, [placed]);

  // A state that has no camps left after a refresh or a new filter is let go.
  const state = byState.has(stateKey) ? STATE_BY_KEY.get(stateKey) : null;
  const frame = state ? stateFrame(state.box) : { x: 0, y: 0, w: INDIA_MAP_VIEW.width };
  const zoom = INDIA_MAP_VIEW.width / frame.w;
  const inView = useMemo(
    () => (state ? placed.filter((c) => c.place.stateKey === state.key) : placed),
    [placed, state],
  );
  const clusters = useMemo(() => clusterCamps(inView, zoom), [inView, zoom]);
  const spot = clusters.find((c) => c.key === spotKey) || null;

  const listed = spot ? spot.camps : state ? inView : camps;
  const title = spot ? spot.label : state ? state.name : 'All India';
  const unplaced = camps.length - placed.length;
  const approx = inView.filter((c) => c.place.approx).length;
  const counts = useMemo(() => {
    const next = { investigate: 0, late: 0, awaiting: 0, on_time: 0 };
    for (const { row } of listed) if (row.attendanceStatus in next) next[row.attendanceStatus] += 1;
    return next;
  }, [listed]);

  const pickState = useCallback((key) => {
    setStateKey((prev) => (prev === key ? '' : key));
    setSpotKey('');
    setShown(LIST_STEP);
  }, []);

  function pickSpot(key) {
    setSpotKey((prev) => (prev === key ? '' : key));
    setShown(LIST_STEP);
  }

  function goBack() {
    if (spot) setSpotKey('');
    else setStateKey('');
    setShown(LIST_STEP);
  }

  return (
    <div className={`cmap${intro ? ' is-intro' : ''}`}>
      <div className="cmap__stage">
        <svg
          className="cmap__svg"
          viewBox={`0 0 ${INDIA_MAP_VIEW.width} ${INDIA_MAP_VIEW.height}`}
          role="group"
          aria-label="Camps on the map of India"
        >
          <g
            className="cmap__zoom"
            style={{ transform: `translate(${-frame.x * zoom}px, ${-frame.y * zoom}px) scale(${zoom})` }}
          >
            <StateLayer byState={byState} selectedKey={state?.key || ''} onPick={pickState} />
            {clusters.map((c, i) => {
              const radius = Math.min(16, 7 + Math.sqrt(c.camps.length) * 1.8);
              const label = `${c.label}: ${plural(c.camps.length)}, ${LEGEND[c.status]}${c.approx ? ' (approximate place)' : ''}`;
              return (
                <g
                  key={c.key}
                  className="cmap__spot"
                  style={{ transform: `translate(${c.point[0]}px, ${c.point[1]}px) scale(${1 / zoom})` }}
                >
                  <g
                    className={`cmap__dot cmap__dot--${c.status}${c.approx ? ' is-approx' : ''}${spot?.key === c.key ? ' is-selected' : ''}`}
                    style={{ '--i': Math.min(i, 15) }}
                    role="button"
                    tabIndex={0}
                    aria-pressed={spot?.key === c.key}
                    aria-label={label}
                    onClick={() => pickSpot(c.key)}
                    onKeyDown={onActivate(() => pickSpot(c.key))}
                  >
                    <title>{label}</title>
                    {c.status === 'investigate' ? <circle className="cmap__pulse" r={radius} /> : null}
                    <circle className="cmap__disc" r={radius} />
                    <text className="cmap__count" fontSize="11" dy="0.35em">{c.camps.length}</text>
                    {state ? <text className="cmap__label" fontSize="9" y={radius + 11}>{c.label}</text> : null}
                  </g>
                </g>
              );
            })}
          </g>
        </svg>

        {!camps.length ? (
          <p className="cmap__message" role="status">{loading ? 'Loading camps…' : emptyText}</p>
        ) : null}
        <p className="cmap__credit">{INDIA_MAP_ATTRIBUTION}</p>
      </div>

      <aside className="cmap__panel" aria-label={`Camps: ${title}`}>
        <div className="cmap__panel-head">
          {spot || state ? (
            <button type="button" className="cmap__back" onClick={goBack}>
              <ArrowLeft size={14} aria-hidden="true" />
              {spot && state ? state.name : 'All India'}
            </button>
          ) : null}
          <h3>
            {title} <span>({listed.length})</span>
          </h3>
          <ul className="cmap__legend" aria-label="Attendance">
            {ATTENDANCE_ORDER.map((status) => (
              <li key={status} className={`cmap__key cmap__key--${status}`}>
                {LEGEND[status]} <strong>{counts[status]}</strong>
              </li>
            ))}
          </ul>
          {approx ? (
            <p className="cmap__note">Dashed dots show the city or state: those camps have no map pin.</p>
          ) : null}
          {unplaced && !state && !spot ? (
            <p className="cmap__note">
              <MapPinOff size={14} aria-hidden="true" />
              {plural(unplaced)} not on the map: no city or state.
            </p>
          ) : null}
        </div>
        <ul className="cmap__list">
          {listed.slice(0, shown).map(({ row }) => (
            <CampCard
              key={row._id || row.campId}
              row={row}
              multiDay={multiDay}
              campLink={campLink}
              renderForecast={renderForecast}
              onViewSelfie={onViewSelfie}
            />
          ))}
        </ul>
        {listed.length > shown ? (
          <button type="button" className="cm-link-btn" onClick={() => setShown((n) => n + LIST_STEP)}>
            Show more ({listed.length - shown})
          </button>
        ) : null}
      </aside>
    </div>
  );
}

/** Typing in the filters above must not redraw the map. */
export default memo(CampMapView);
