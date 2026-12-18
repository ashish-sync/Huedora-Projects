import { Link } from 'react-router-dom';
import { formatPct, formatQty } from './opsOverviewModel.js';
import './opsDashboard.css';

export function Panel({ title, subtitle, action = null, className = '', children }) {
  return (
    <section className={`opx-panel${className ? ` ${className}` : ''}`} aria-label={title}>
      <header className="opx-panel__head">
        <div>
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Row({ href, className, children }) {
  return href
    ? <Link to={href} className={`${className} is-link`}>{children}</Link>
    : <div className={className}>{children}</div>;
}

/** One whole split into named parts: a thin bar, then a row of figures for each part. */
export function SplitBreakdown({ parts = [] }) {
  return (
    <>
      <div className="opx-split" aria-hidden="true">
        {parts.filter((p) => p.qty > 0).map((p) => (
          <i key={p.key} className={`tone-${p.tone}`} style={{ flexGrow: p.qty }} title={`${p.label}: ${formatQty(p.qty)}`} />
        ))}
      </div>
      <div className="opx-rows">
        {parts.map((p) => (
          <Row key={p.key} href={p.href} className={`opx-row opx-row--split${p.qty ? '' : ' is-zero'}`}>
            <i className={`opx-swatch tone-${p.tone}`} aria-hidden="true" />
            <span className="opx-row__label">{p.label}</span>
            {p.detail ? <span className="opx-row__detail">{p.detail}</span> : null}
            <strong>{formatQty(p.qty)}</strong>
            <span className="opx-row__pct">{formatPct(p.pct)}</span>
          </Row>
        ))}
      </div>
    </>
  );
}

/** Measures compared on one shared scale (the largest fills the track unless `max` is given). */
export function BarBreakdown({ rows = [], max }) {
  const top = max ?? Math.max(1, ...rows.map((r) => Number(r.size) || 0));
  return (
    <div className="opx-rows">
      {rows.map((r) => {
        const width = Math.min(100, Math.max(0, ((Number(r.size) || 0) / top) * 100));
        return (
          <Row key={r.key} href={r.href} className={`opx-row opx-row--bar${r.size ? '' : ' is-zero'}`}>
            <span className="opx-row__label">{r.label}</span>
            {r.detail ? <span className="opx-row__detail">{r.detail}</span> : null}
            <strong>{r.value}</strong>
            <span className="opx-track" aria-hidden="true"><i style={{ width: `${width}%` }} /></span>
          </Row>
        );
      })}
    </div>
  );
}
