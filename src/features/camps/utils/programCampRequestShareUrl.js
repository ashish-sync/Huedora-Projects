/**
 * Build the clipboard URL for a Program Camp Request form link.
 * Prefer a clean absolute server URL from mint. Only fall back to the browser
 * origin when the server embedded a comma-joined CLIENT_ORIGIN allowlist.
 */
export function resolveProgramCampRequestShareUrl(payload = {}, browserOrigin = '') {
  const data = payload?.data?.data || payload?.data || payload || {};
  const serverUrl = String(data.url || '').trim();
  const path = String(data.path || '').trim()
    || (data.token ? `/c/${String(data.token).trim()}` : '');

  if (serverUrl && !serverUrl.includes(',') && /^https?:\/\//i.test(serverUrl)) {
    return serverUrl;
  }

  if (!path) return '';
  const origin = String(browserOrigin || '').replace(/\/$/, '');
  if (!origin) return path.startsWith('/') ? path : `/${path}`;
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}
