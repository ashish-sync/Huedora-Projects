import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { formatTime } from '../../../shared/dateFormat.js';
import '../zenCampBrief.css';

/** Reopening Zen within this time shows the brief it already has. */
const FRESH_MS = 60 * 1000;

/** Screens where a look at the camps helps; elsewhere Zen opens without asking the server. */
const BRIEF_MODULES = new Set(['Home', 'Camp One', 'Sab Theek', 'Tracking Dashboard', 'Client One Portal']);
export const hasCampBrief = (module) => BRIEF_MODULES.has(module);

/**
 * Camps at a glance when Zen opens: figures to tap and the most urgent camps. Loaded once per
 * opening (no polling), and left out quietly when the person has no camp access or it can't load.
 */
export default function ZenCampBrief({ isOpen, loadBrief, onAsk }) {
  const [state, setState] = useState({ status: 'loading', brief: null });
  const loadedAt = useRef(0);

  useEffect(() => {
    if (!isOpen || Date.now() - loadedAt.current < FRESH_MS) return undefined;
    const controller = new AbortController();
    Promise.resolve(loadBrief({ signal: controller.signal }))
      .then((brief) => {
        if (controller.signal.aborted) return;
        loadedAt.current = Date.now();
        setState({ status: 'ready', brief: brief?.tiles?.length ? brief : null });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState((s) => ({ status: 'ready', brief: s.brief }));
      });
    return () => controller.abort();
  }, [isOpen, loadBrief]);

  if (state.status === 'loading') {
    return (
      <div className="zen-brief" role="status" aria-label="Checking your camps">
        <div className="zen-brief__tiles" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <span key={i} className="zen-brief__tile zen-brief__tile--loading" />)}
        </div>
      </div>
    );
  }
  const { brief } = state;
  if (!brief) return null;

  return (
    <section className="zen-brief" aria-label="Camps at a glance">
      <p className="zen-brief__heading">
        <span>Camps at a glance</span>
        <span className="zen-brief__time">as of {formatTime(brief.asOf)}</span>
      </p>
      <div className="zen-brief__tiles">
        {brief.tiles.map((tile) => (
          <button key={tile.key} type="button" className={`zen-brief__tile zen-tone--${tile.tone}`} onClick={() => onAsk(tile.ask)}>
            <span className="zen-brief__value">{tile.value}</span>
            <span className="zen-brief__label">{tile.label}</span>
          </button>
        ))}
      </div>
      {brief.top?.length ? (
        <ul className="zen-brief__top">
          {brief.top.map((item) => (
            <li key={item.id}>
              <button type="button" className={`zen-brief__camp zen-tone--${item.tone}`} onClick={() => onAsk(item.ask)}>
                <span className="zen-brief__camp-text">
                  <strong>{item.title}</strong>
                  <span>{item.reason}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
