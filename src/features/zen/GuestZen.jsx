import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiUrl } from '../../shared/config.js';
import { getClientOneToken } from '../clientOne/clientOneSession.js';
import { createApiZenAdapter } from './adapters/apiZenAdapter.js';
import { ZenProvider } from './ZenContext.jsx';
import ZenLauncherButton from './components/ZenLauncherButton.jsx';
import ZenDrawerHost from './components/ZenDrawerHost.jsx';

/** What the drawer calls each outside page (also picks its starter questions). */
export const GUEST_MODULES = Object.freeze({
  'request-form': 'Camp Request Form',
  'activity-form': 'Activity Form',
  'client-one': 'Client One Portal',
});

/** Shown if the server is too old to have the help-only Zen. */
const unavailable = {
  mode: 'live',
  async sendMessage() {
    return {
      id: `zen-${Date.now()}`,
      role: 'assistant',
      text: 'Zen help is not available on this page yet. Please ask your TYLO One contact.',
      createdAt: new Date().toISOString(),
    };
  },
};

/**
 * Zen adapter for outside pages: talks to /zen/guest/* with the page's own link (or Client One
 * session) as its pass. No staff sign-in, no cookies. Forms get help only; Client One also gets
 * live answers about that login's own camps.
 */
export function createGuestZenAdapter(page, getToken, fetchImpl = globalThis.fetch) {
  return createApiZenAdapter({
    fallback: unavailable,
    localHelp: false,
    fetchImpl: (path, options = {}) => {
      const guestPath = String(path).replace(/^\/zen\//, '/zen/guest/');
      const token = getToken();
      return fetchImpl(apiUrl(guestPath), {
        ...options,
        credentials: 'omit',
        headers: { ...(options.headers || {}), ...(token ? { 'X-Zen-Pass': `${page} ${token}` } : {}) },
      });
    },
  });
}

const GUEST_USER = Object.freeze({ _id: 'guest' });

/** Client One stores its session after the PIN step: show Zen only once signed in. */
function useClientOneSignedIn(enabled) {
  const [signedIn, setSignedIn] = useState(() => enabled && Boolean(getClientOneToken('external')));
  useEffect(() => {
    if (!enabled) return undefined;
    const check = () => setSignedIn(Boolean(getClientOneToken('external')));
    const timer = window.setInterval(check, 2000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return signedIn;
}

/**
 * Wrap an outside page to give it Zen: <GuestZen page="activity-form"><CampExecutePage /></GuestZen>.
 * The link token comes from the route (/c/:token, /e/:token).
 */
export default function GuestZen({ page, children }) {
  const { token } = useParams();
  const isClientOne = page === 'client-one';
  const signedIn = useClientOneSignedIn(isClientOne);
  const adapter = useMemo(
    () => createGuestZenAdapter(page, () => (isClientOne ? getClientOneToken('external') : token || '')),
    [page, isClientOne, token],
  );
  // Never send the link token as the page id: it stays in the pass header only
  const context = useMemo(() => ({ module: GUEST_MODULES[page], pageId: page, guest: true }), [page]);
  const show = isClientOne ? signedIn : Boolean(token);

  return (
    <ZenProvider user={show ? GUEST_USER : null} adapter={adapter} context={context}>
      {children}
      {show ? (
        <>
          <ZenLauncherButton />
          <ZenDrawerHost />
        </>
      ) : null}
    </ZenProvider>
  );
}
