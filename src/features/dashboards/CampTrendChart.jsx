import { useState } from 'react';
import { formatDate } from '../../shared/dateFormat.js';
import { axisTicks, formatQty } from './opsOverviewModel.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_LABELS = 6;

function axisLabel(iso, unit) {
  const [y, m, d] = iso.split('-');
  const month = MONTHS[Number(m) - 1];
  return unit === 'month' ? `${month} ${y.slice(2)}` : `${d} ${month}`;
}

function periodLabel(point) {
  return point.from === point.to
    ? formatDate(point.from)
    : `${formatDate(point.from)} to ${formatDate(point.to)}`;
}

/** Camps per day, week or month: stacked columns with hover, arrow keys and a table view. */
export default function CampTrendChart({ trend, asTable = false }) {
  const [active, setActive] = useState(null);
  const points = trend?.points || [];
  const total = points.reduce((sum, p) => sum + p.active + p.cancelled, 0);

  if (!total) return <p className="opx-empty">No camps are dated in this period.</p>;

  if (asTable) {
    return (
      <div className="opx-table-wrap">
        <table className="opx-table">
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col" className="num">Planned or held</th>
              <th scope="col" className="num">Cancelled</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.from}>
                <td>{periodLabel(p)}</td>
                <td className="num">{formatQty(p.active)}</td>
                <td className="num">{formatQty(p.cancelled)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const ticks = axisTicks(Math.max(...points.map((p) => p.active + p.cancelled)));
  const top = ticks.at(-1);
  const labelEvery = Math.ceil(points.length / MAX_LABELS);
  const point = active == null ? null : points[active];
  const centre = active == null ? 0 : ((active + 0.5) / points.length) * 100;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      setActive(null);
      return;
    }
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? -1) + move)));
  };

  return (
    <div className="opx-chart">
      <div
        className="opx-chart__plot"
        role="group"
        aria-label="Camps over time. Use the left and right arrow keys to read each period."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((i) => i ?? points.length - 1)}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        <div className="opx-chart__grid" aria-hidden="true">
          {ticks.map((tick) => (
            <div key={tick} className="opx-chart__line" style={{ bottom: `${(tick / top) * 100}%` }}>
              <span>{formatQty(tick)}</span>
            </div>
          ))}
        </div>
        <div className="opx-chart__columns" aria-hidden="true">
          {points.map((p, i) => (
            <div
              key={p.from}
              className={`opx-chart__slot${i === active ? ' is-active' : ''}`}
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
            >
              <div className="opx-chart__stack" style={{ height: `${((p.active + p.cancelled) / top) * 100}%` }}>
                {p.cancelled ? <i className="is-cancelled" style={{ flexGrow: p.cancelled }} /> : null}
                {p.active ? <i className="is-planned" style={{ flexGrow: p.active }} /> : null}
              </div>
            </div>
          ))}
        </div>
        {point ? (
          <div
            className="opx-tip"
            role="status"
            style={{ left: `${centre}%`, transform: `translateX(-${centre}%)` }}
          >
            <p>{periodLabel(point)}</p>
            <div><i className="is-planned" /><strong>{formatQty(point.active)}</strong> planned or held</div>
            <div><i className="is-cancelled" /><strong>{formatQty(point.cancelled)}</strong> cancelled</div>
          </div>
        ) : null}
      </div>
      <div className="opx-chart__axis" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.from}>{i % labelEvery === 0 ? <b>{axisLabel(p.from, trend.unit)}</b> : null}</span>
        ))}
      </div>
      <ul className="opx-legend">
        <li><i className="is-planned" />Planned or held</li>
        <li><i className="is-cancelled" />Cancelled</li>
      </ul>
      {trend.truncated ? <p className="opx-note">Showing the latest 24 months.</p> : null}
    </div>
  );
}
