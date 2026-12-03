import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiUrl } from '../../shared/config.js';

const MISS_PREFIX = 'tylo_reroute_miss:';
/** Short negative cache so new admin rules apply quickly without hammering resolve. */
const MISS_TTL_MS = 60_000;

function shouldSkipPath(pathname = '') {
  const path = String(pathname || '');
  return (
    path.startsWith('/login')
    || path.startsWith('/master-one')
    || path.startsWith('/access-control')
    || path.startsWith('/audit')
    || path.startsWith('/email-centre')
    || path === '/'
  );
}

function readMiss(pathWithSearch) {
  try {
    const raw = sessionStorage.getItem(`${MISS_PREFIX}${pathWithSearch}`);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at)) return false;
    if (Date.now() - at > MISS_TTL_MS) {
      sessionStorage.removeItem(`${MISS_PREFIX}${pathWithSearch}`);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function writeMiss(pathWithSearch) {
  try {
    sessionStorage.setItem(`${MISS_PREFIX}${pathWithSearch}`, String(Date.now()));
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Asks the server whether the current SPA URL should be rewritten.
 * Resolution (loop prevention, query preservation, hit logging) stays server-side;
 * the SPA only applies the returned destination so shared client links keep working
 * on the static host without changing original URLs.
 *
 * Non-blocking: pages render immediately; a match triggers replace navigation.
 * Negative results are cached for the browser tab to avoid repeat lookups.
 */
export default function RerouterGuard({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const lastCheckedRef = useRef('');

  useEffect(() => {
    if (shouldSkipPath(location.pathname)) return undefined;

    const pathWithSearch = `${location.pathname || '/'}${location.search || ''}`;
    if (lastCheckedRef.current === pathWithSearch) return undefined;
    if (readMiss(pathWithSearch)) {
      lastCheckedRef.current = pathWithSearch;
      return undefined;
    }
    lastCheckedRef.current = pathWithSearch;

    const controller = new AbortController();
    const params = new URLSearchParams({ path: pathWithSearch });

    (async () => {
      try {
        const res = await fetch(apiUrl(`/rerouter/resolve?${params}`), {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          writeMiss(pathWithSearch);
          return;
        }
        const json = await res.json().catch(() => null);
        const data = json?.data;
        if (!data?.matched || !data.destinationUrl) {
          writeMiss(pathWithSearch);
          return;
        }

        const dest = String(data.destinationUrl);
        if (/^https?:\/\//i.test(dest)) {
          window.location.replace(dest);
          return;
        }
        const nextPath = dest.startsWith('/') ? dest : `/${dest}`;
        if (nextPath === pathWithSearch) return;
        lastCheckedRef.current = nextPath;
        navigate(nextPath, { replace: true });
      } catch {
        /* ignore network / abort — leave the original page as-is */
      }
    })();

    return () => controller.abort();
  }, [location.pathname, location.search, navigate]);

  return children;
}
