import { buzzApi } from '../buzzApi.js';

/**
 * GIPHY search for Buzz Box. GIPHY's rules: call it straight from the browser (no server proxy),
 * don't cache results or re-host files, leave media URLs untouched, and show "Powered by GIPHY".
 */
const GIPHY_BASE = 'https://api.giphy.com/v1/gifs';
export const GIF_PAGE_SIZE = 24;
/** GIPHY rejects longer searches. */
export const GIF_QUERY_MAX = 50;

/** error.code: not_configured | bad_key | rate_limited | failed */
function gifError(code, message) {
  return Object.assign(new Error(message), { code });
}

let keyPromise = null;

function loadKey() {
  if (!keyPromise) {
    keyPromise = buzzApi.mediaConfig()
      .then((res) => String(res?.data?.giphyApiKey || ''))
      .then((key) => {
        // Ask again next time, so GIFs start working as soon as the key is added
        if (!key) keyPromise = null;
        return key;
      }, (err) => {
        keyPromise = null;
        throw err;
      });
  }
  return keyPromise;
}

/** @internal test helper */
export function __resetGiphyForTests() {
  keyPromise = null;
}

function toGif(row) {
  const images = row?.images || {};
  const full = images.fixed_height || {};
  const thumb = images.fixed_width || full;
  const url = full.webp || full.url;
  if (!row?.id || !url) return null;
  return {
    previewUrl: thumb.webp || thumb.url || url,
    previewWidth: Number(thumb.width) || 200,
    previewHeight: Number(thumb.height) || 200,
    // Exactly what is saved with the post
    media: {
      kind: 'gif',
      id: String(row.id),
      url,
      stillUrl: images.fixed_height_still?.url || '',
      title: String(row.title || '').trim() || 'GIF',
      width: Number(full.width) || 0,
      height: Number(full.height) || 0,
    },
  };
}

/** Trending GIFs when the query is empty, otherwise a search. Always G-rated. */
export async function fetchGifs(query, { offset = 0, signal } = {}) {
  const key = await loadKey();
  if (!key) throw gifError('not_configured', 'GIFs are not set up yet. Ask your admin to add the GIPHY key.');
  const q = String(query || '').trim().slice(0, GIF_QUERY_MAX);
  const params = new URLSearchParams({
    api_key: key,
    limit: String(GIF_PAGE_SIZE),
    offset: String(offset),
    rating: 'g',
  });
  if (q) {
    params.set('q', q);
    params.set('lang', 'en');
  }
  let res;
  try {
    res = await fetch(`${GIPHY_BASE}/${q ? 'search' : 'trending'}?${params}`, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw gifError('failed', 'Could not reach GIPHY. Check your connection and try again.');
  }
  if (res.status === 429) {
    throw gifError('rate_limited', 'GIF search is busy right now. Try again in a while.');
  }
  if (res.status === 401 || res.status === 403) {
    throw gifError('bad_key', 'GIPHY did not accept the key. Ask your admin to check it.');
  }
  if (!res.ok) throw gifError('failed', 'Could not load GIFs. Try again.');
  const body = await res.json();
  const rows = Array.isArray(body?.data) ? body.data : [];
  const page = body?.pagination || {};
  const nextOffset = offset + rows.length;
  return {
    gifs: rows.map(toGif).filter(Boolean),
    nextOffset,
    // GIPHY stops trending at offset 499 and search at 4999
    hasMore: rows.length > 0 && nextOffset < Math.min(Number(page.total_count) || 0, q ? 4999 : 499),
  };
}
