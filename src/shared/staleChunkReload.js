/**
 * After a deploy the old screen files are gone, so a tab opened before the deploy
 * fails to load the next screen. Vite reports that as `vite:preloadError`: reload
 * once to pick up the new files. A short guard stops a reload loop if the files
 * are really missing.
 */
const KEY = 'tylo_stale_chunk_reload_at';
const GUARD_MS = 30_000;

export function handleStaleChunk(event, {
  storage = window.sessionStorage,
  reload = () => window.location.reload(),
  now = Date.now(),
} = {}) {
  let last = 0;
  try {
    last = Number(storage.getItem(KEY)) || 0;
  } catch {
    /* storage blocked: still reload once */
  }
  if (last && now - last < GUARD_MS) return false; // just reloaded: let the error show
  try {
    storage.setItem(KEY, String(now));
  } catch {
    /* ignore */
  }
  event?.preventDefault?.();
  reload();
  return true;
}

export function installStaleChunkReload(target = window) {
  target.addEventListener('vite:preloadError', (event) => handleStaleChunk(event));
}
