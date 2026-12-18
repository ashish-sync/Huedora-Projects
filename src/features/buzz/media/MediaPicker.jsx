import { Component, lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { fetchGifs, GIF_QUERY_MAX } from './giphy.js';
import { STICKER_CATEGORIES, stickerUrl } from './stickers.js';

const EmojiTab = lazy(() => import('./EmojiTab.jsx'));

const MEDIA_TABS = [
  { id: 'emoji', label: 'Emoji' },
  { id: 'sticker', label: 'Stickers' },
  { id: 'gif', label: 'GIFs' },
];

const SEARCH_DELAY_MS = 450;

/** A failed emoji download (offline, or a new release mid-session) must not take the page down. */
class TabBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <p className="tylo-buzz-picker__note" role="alert">Could not load emoji. Refresh the page and try again.</p>
      : this.props.children;
  }
}

function StickerTab({ onSelect }) {
  const [categoryId, setCategoryId] = useState(STICKER_CATEGORIES[0].id);
  const category = STICKER_CATEGORIES.find((row) => row.id === categoryId);
  return (
    <>
      <div className="tylo-buzz-picker__cats" role="group" aria-label="Sticker categories">
        {STICKER_CATEGORIES.map((row) => (
          <button
            key={row.id}
            type="button"
            aria-pressed={row.id === categoryId}
            className={row.id === categoryId ? 'is-active' : ''}
            onClick={() => setCategoryId(row.id)}
          >
            {row.label}
          </button>
        ))}
      </div>
      <div className="tylo-buzz-picker__scroll tylo-buzz-picker__stickers">
        {category.stickers.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            aria-label={sticker.label}
            title={sticker.label}
            onClick={() => onSelect({ kind: 'sticker', id: sticker.id })}
          >
            <img src={stickerUrl(sticker.id)} alt="" width="84" height="84" />
          </button>
        ))}
      </div>
    </>
  );
}

const NO_GIFS = { gifs: [], nextOffset: 0, hasMore: false };

function GifTab({ onSelect }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(NO_GIFS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestRef = useRef(null);

  // Wait for a typing pause: every search counts towards GIPHY's hourly limit
  useEffect(() => {
    const next = text.trim();
    const timer = window.setTimeout(() => setQuery(next.length === 1 ? '' : next), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);

  async function load(offset) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError(null);
    if (!offset) setResult(NO_GIFS);
    try {
      const next = await fetchGifs(query, { offset, signal: controller.signal });
      if (controller.signal.aborted) return;
      setResult((prev) => {
        const seen = new Set(prev.gifs.map((gif) => gif.media.id));
        return { ...next, gifs: [...prev.gifs, ...next.gifs.filter((gif) => !seen.has(gif.media.id))] };
      });
    } catch (err) {
      if (!controller.signal.aborted) setError(err);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    load(0);
    return () => requestRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load reads the current query
  }, [query]);

  return (
    <>
      <div className="tylo-buzz-picker__search">
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={GIF_QUERY_MAX}
          placeholder="Search GIPHY"
          aria-label="Search GIFs"
        />
        <span className="tylo-buzz-picker__giphy">Powered by GIPHY</span>
      </div>
      <div className="tylo-buzz-picker__scroll" aria-busy={loading}>
        <div className="tylo-buzz-picker__gifs">
          {result.gifs.map((gif) => (
            <button
              key={gif.media.id}
              type="button"
              aria-label={gif.media.title}
              title={gif.media.title}
              onClick={() => onSelect(gif.media)}
            >
              <img
                src={gif.previewUrl}
                alt=""
                width={gif.previewWidth}
                height={gif.previewHeight}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
        {error ? (
          <div className="tylo-buzz-picker__note" role="alert">
            <p>{error.message || 'Could not load GIFs. Try again.'}</p>
            <button type="button" onClick={() => load(result.nextOffset)}>Try again</button>
          </div>
        ) : null}
        {loading ? <p className="tylo-buzz-picker__note" role="status">Loading GIFs…</p> : null}
        {!loading && !error && !result.gifs.length ? (
          <p className="tylo-buzz-picker__note" role="status">No GIFs found. Try another word.</p>
        ) : null}
        {!loading && !error && result.hasMore ? (
          <button type="button" className="tylo-buzz-picker__more" onClick={() => load(result.nextOffset)}>
            Show more
          </button>
        ) : null}
      </div>
    </>
  );
}

const TOOL_ICONS = {
  emoji: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 14.5c1 1.4 2.4 2 4 2s3-.6 4-2" />
      <path d="M9 9.5h.01M15 9.5h.01" strokeWidth="2.6" />
    </>
  ),
  sticker: (
    <>
      <path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6Z" />
      <path d="M13 20v-4a3 3 0 0 1 3-3h4" />
    </>
  ),
  gif: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10 10.2A2.2 2.2 0 1 0 10 13.8V12H9M13 9.5v5M16 14.5v-5h2.5M16 12h2" />
    </>
  ),
};

/** The Emoji / Stickers / GIFs buttons. `openTab` is the open tab id, or null when closed. */
export function MediaPickerButtons({ openTab, onChange, controls, disabled }) {
  return (
    <div className="tylo-buzz-media-tools" role="group" aria-label="Add emoji, sticker or GIF">
      {MEDIA_TABS.map((row) => (
        <button
          key={row.id}
          type="button"
          className={openTab === row.id ? 'is-active' : ''}
          aria-expanded={openTab === row.id}
          aria-controls={openTab ? controls : undefined}
          onClick={() => onChange(openTab === row.id ? null : row.id)}
          disabled={disabled}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {TOOL_ICONS[row.id]}
          </svg>
          {row.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Emoji / sticker / GIF picker shared by the post and poll composers.
 * Keep it outside any <form>: Enter in a search box would submit the form.
 */
export default function MediaPicker({ id, tab, onEmoji, onMedia, onClose }) {
  return (
    <section id={id} className="tylo-buzz-picker" aria-label="Emoji, stickers and GIFs">
      <div className="tylo-buzz-picker__head">
        <strong>{MEDIA_TABS.find((row) => row.id === tab)?.label}</strong>
        <button type="button" className="tylo-buzz-picker__close" onClick={onClose}>Done</button>
      </div>
      <div className="tylo-buzz-picker__panel">
        {tab === 'emoji' ? (
          <TabBoundary>
            <Suspense fallback={<p className="tylo-buzz-picker__note" role="status">Loading emoji…</p>}>
              <EmojiTab onSelect={onEmoji} />
            </Suspense>
          </TabBoundary>
        ) : null}
        {tab === 'sticker' ? <StickerTab onSelect={onMedia} /> : null}
        {tab === 'gif' ? <GifTab onSelect={onMedia} /> : null}
      </div>
    </section>
  );
}
