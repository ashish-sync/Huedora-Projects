import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiUrl, checkServerLive } from '../shared/api.js';
import { MODULE_PATH } from '../shared/moduleRoutes.js';

const POLL_MS = 45_000;

async function checkServerReady({ signal } = {}) {
  const res = await fetch(apiUrl('/ready'), {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    signal,
  });
  const json = await res.json().catch(() => ({}));
  const data = json?.data || json || {};
  if (!res.ok) {
    return {
      ok: false,
      status: data.status || 'not_ready',
      reason: data.reason || `Server returned ${res.status}`,
      data,
    };
  }
  return {
    ok: true,
    status: data.status || 'ok',
    degraded: Boolean(data.degraded) || data.status === 'degraded',
    reason: data.reason || '',
    data,
  };
}

function resolveTone({ checking, liveOk, ready }) {
  if (checking && liveOk == null) return 'checking';
  if (!liveOk) return 'down';
  if (!ready?.ok) return 'down';
  if (ready.degraded) return 'degraded';
  return 'ok';
}

function toneTitle(tone) {
  switch (tone) {
    case 'ok':
      return 'Sab Theek ? — open same-day camp monitoring';
    case 'degraded':
      return 'Sab Theek ? — Mostly (API degraded) — open camp monitoring';
    case 'down':
      return 'Sab Theek ? — Nahi (API issue) — open camp monitoring';
    default:
      return 'Sab Theek ? — checking systems…';
  }
}

/**
 * Header entry for Sab Theek? (camp monitoring).
 * Keeps a live/ready pulse tone on the chip; primary click opens /sab-theek.
 */
export default function HeaderPulseIndicator() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [checking, setChecking] = useState(true);
  const [liveOk, setLiveOk] = useState(null);
  const [ready, setReady] = useState(null);
  const abortRef = useRef(null);
  const isActive = pathname === MODULE_PATH.SAB_THEEK || pathname.startsWith(`${MODULE_PATH.SAB_THEEK}/`);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setChecking(true);
    try {
      await checkServerLive({ signal: controller.signal });
      if (controller.signal.aborted) return;
      setLiveOk(true);
      try {
        const readyResult = await checkServerReady({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setReady(readyResult);
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setReady({ ok: false, status: 'error', reason: err?.message || 'Ready check failed' });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setLiveOk(false);
      setReady({ ok: false, status: 'error', reason: err?.message || 'Live check failed' });
    } finally {
      if (!controller.signal.aborted) {
        setChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    return () => {
      clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [refresh]);

  const tone = resolveTone({ checking, liveOk, ready });
  const title = toneTitle(tone);

  return (
    <div className="header-pulse">
      <button
        type="button"
        className={`header-pulse__btn is-${tone}${isActive ? ' is-active' : ''}`}
        aria-label="Sab Theek ?"
        aria-current={isActive ? 'page' : undefined}
        title={title}
        onClick={() => {
          if (!isActive) navigate(MODULE_PATH.SAB_THEEK);
          else refresh();
        }}
      >
        <span className={`header-pulse__glyph header-pulse__glyph--${tone}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <path
              d="M3 12h3.2l2.1-4.5 3.4 9 2.3-4.5H21"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="header-pulse__label">Sab Theek ?</span>
        <span className={`header-pulse__dot header-pulse__dot--${tone}`} aria-hidden="true" />
      </button>
    </div>
  );
}
