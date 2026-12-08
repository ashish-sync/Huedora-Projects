import { useEffect, useMemo, useState } from 'react';
import BrandLogo from './BrandLogo.jsx';
import { API_BASE, checkServerLive } from '../shared/api.js';

function isLocalHost() {
  if (typeof window === 'undefined') return false;
  const host = String(window.location.hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function isProductionApiHost() {
  return /api\.tylo\.systems/i.test(String(API_BASE || ''));
}

/**
 * Overlays a connecting / error screen while probing the API.
 * Children mount immediately so AuthProvider can call /auth/me in parallel with /live.
 *
 * Production (api.tylo.systems) gets a longer, quieter retry loop — brief free-tier
 * wakeups / overload should not strand users on "Unable to connect" after one blip.
 */
export default function ServerGate({ children }) {
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [attempt, setAttempt] = useState(0);
  const local = useMemo(() => isLocalHost(), []);
  const prodApi = useMemo(() => isProductionApiHost(), []);

  useEffect(() => {
    let cancelled = false;
    const maxAttempts = prodApi ? 8 : local ? 4 : 6;
    const perTryMs = prodApi ? 15000 : 10000;

    const probe = async () => {
      setStatus('loading');
      for (let i = 1; i <= maxAttempts; i += 1) {
        if (cancelled) return;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), perTryMs);
        try {
          await checkServerLive({ signal: controller.signal });
          if (!cancelled) {
            try {
              sessionStorage.setItem('tylo.apiLiveAt', String(Date.now()));
            } catch {
              /* ignore */
            }
            setStatus('ready');
          }
          return;
        } catch {
          if (cancelled) return;
          if (i < maxAttempts) {
            await new Promise((resolve) => window.setTimeout(resolve, Math.min(i * 1500, 4000)));
          }
        } finally {
          window.clearTimeout(timeout);
        }
      }
      if (!cancelled) setStatus('error');
    };

    probe();
    return () => {
      cancelled = true;
    };
  }, [attempt, local, prodApi]);

  // Keep retrying quietly after an error so a temporary outage self-heals.
  useEffect(() => {
    if (status !== 'error') return undefined;
    const id = window.setTimeout(() => setAttempt((n) => n + 1), prodApi ? 12000 : 8000);
    return () => window.clearTimeout(id);
  }, [status, attempt, prodApi]);

  return (
    <>
      {children}
      {status !== 'ready' ? (
        <div
          className="boot-gate"
          role="status"
          aria-live="polite"
          aria-busy={status === 'loading'}
        >
          <div className="boot-gate-card">
            <BrandLogo className="boot-gate-logo" size={88} />
            <p className="brand-wordmark brand-wordmark--gate">
              TYLO <span>One</span>
            </p>
            {status === 'loading' ? (
              <>
                <div className="boot-gate-spinner" aria-hidden="true" />
                <h1>Connecting</h1>
                <p className="muted">
                  {prodApi
                    ? 'Waking the API — this can take a few seconds after idle.'
                    : 'Checking server availability.'}
                </p>
                <p className="boot-gate-footnote">Please wait.</p>
              </>
            ) : (
              <>
                <h1>Unable to connect</h1>
                <p className="muted">
                  TYLO One could not reach the API at <code>{API_BASE}</code>.
                  <br />
                  {local ? (
                    <>
                      Start the server with <code>npm run dev:server</code> or{' '}
                      <code>npm run dev</code> from the project root.
                    </>
                  ) : (
                    <>
                      This is usually temporary (API restart or brief overload). Retry in a moment —
                      Camp-wise Monitoring refreshes will keep your last loaded rows when possible.
                    </>
                  )}
                </p>
                <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
                  Try again
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
