import { useEffect, useId, useRef, useState } from 'react';
import { QIE_TICK_LEGEND } from './qieIndicators.js';
import QieIndicatorMark from './QieIndicatorMark.jsx';

/** Info popover explaining Single tick (Verified) vs Double tick (TYLO Certified). */
export default function QieTickLegend({ className = '' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={`qie-tick-legend${className ? ` ${className}` : ''}`} ref={rootRef}>
      <button
        type="button"
        className="qie-tick-legend__trigger"
        aria-expanded={open}
        aria-controls={panelId}
        title="Verification tick meanings"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="qie-tick-legend__trigger-icon" aria-hidden="true">i</span>
        <span className="qie-tick-legend__trigger-label">Ticks</span>
      </button>
      {open ? (
        <div
          id={panelId}
          className="qie-tick-legend__panel"
          role="dialog"
          aria-label="Contact verification tick meanings"
        >
          {QIE_TICK_LEGEND.map((row, index) => (
            <div
              key={row.id}
              className={`qie-tick-legend__row${index > 0 ? ' qie-tick-legend__row--divided' : ''}`}
            >
              <span className="qie-tick-legend__glyph" aria-hidden="true">
                <QieIndicatorMark display={row.id === 'certified' ? 'certified' : 'verified'} />
              </span>
              <div className="qie-tick-legend__copy">
                <strong className="qie-tick-legend__title">{row.title}</strong>
                <p className="qie-tick-legend__desc">{row.description}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
