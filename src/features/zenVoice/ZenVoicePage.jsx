import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import PageShell from '../../components/ui/PageShell.jsx';
import { MODULE } from '../../shared/labels.js';
import { api } from '../../shared/api.js';
import { streamSpeech, wavBlob } from './zenVoiceAudio.js';
import './zenVoice.css';

const PREVIEW = {
  Female: 'Namaste! Main Zen hoon. Bataiye, aaj main aapki kya madad kar sakti hoon?',
  Male: 'Namaste! Main Zen hoon. Bataiye, aaj main aapki kya madad kar sakta hoon?',
};
const PLACEHOLDER = 'Type or paste text. Hinglish works too: "Kal ki meeting 11 baje hai, please report ready rakhna."';

const store = {
  get: (k, d) => { try { return localStorage.getItem(`tylo.zenVoice.${k}`) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(`tylo.zenVoice.${k}`, v); } catch { /* private mode */ } },
};

function PlayIcon({ stop }) {
  return stop ? <Square fill="currentColor" aria-hidden="true" /> : <Play fill="currentColor" aria-hidden="true" />;
}

/** Zen Voice: Hinglish and Indian English text to speech, for signed-in users. */
export default function ZenVoicePage() {
  const [config, setConfig] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [voice, setVoice] = useState(() => store.get('voice', ''));
  const [speed, setSpeed] = useState(() => Number(store.get('speed', '1')) || 1);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(null); // null | 'generate' | voice id being previewed
  const [status, setStatus] = useState({ text: '', error: false });
  const [result, setResult] = useState(null); // { url, name, meta }
  const current = useRef(null); // { controller, live }
  const playerRef = useRef(null);

  useEffect(() => {
    let alive = true;
    api('/zen-voice/status').then(
      ({ data }) => {
        if (!alive) return;
        setConfig(data);
        setVoice((v) => (data.voices.some((x) => x.id === v) ? v : data.voices[0]?.id || ''));
      },
      (err) => alive && setLoadError(err.message || 'Zen Voice is not available right now.'),
    );
    return () => { alive = false; };
  }, []);

  // Free the last clip and stop any sound when leaving the page.
  useEffect(() => () => {
    current.current?.controller.abort();
    current.current?.live?.stop();
  }, []);
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url); }, [result]);

  const say = (text, error = false) => setStatus({ text, error });
  const maxChars = config?.maxChars || 3000;
  const speedRange = config?.speed || { min: 0.5, max: 2, default: 1 };

  const speak = useCallback(async ({ text, voiceId, mode }) => {
    const controller = new AbortController();
    current.current = { controller, live: null };
    setBusy(mode);
    const t0 = performance.now();
    try {
      const out = await streamSpeech({
        text, voice: voiceId, speed, signal: controller.signal,
        onStatus: (msg) => say(msg),
        onPlayer: (live) => { if (current.current) current.current.live = live; },
      });
      return { ...out, ms: performance.now() - t0 };
    } catch (err) {
      if (err.name === 'AbortError') say('Stopped.');
      else say(err.message || 'Connection lost. Please try again.', true);
      return null;
    } finally {
      // Keep Stop while queued audio is still playing.
      const mine = current.current;
      const wait = controller.signal.aborted ? 0 : (mine?.live?.remaining() || 0);
      setTimeout(() => {
        if (current.current === mine) { current.current = null; setBusy(null); }
      }, wait * 1000);
    }
  }, [speed]);

  function stopAll() {
    if (!current.current) return;
    current.current.controller.abort();
    current.current.live?.stop();
    current.current = null;
    setBusy(null);
    say('Stopped.');
  }

  async function generate() {
    if (busy) return;
    const text = input.trim();
    if (!text) { say('Please type some text first.', true); return; }
    if (text.length > maxChars) { say(`Please shorten the text to ${maxChars} characters.`, true); return; }
    playerRef.current?.pause();
    const out = await speak({ text, voiceId: voice, mode: 'generate' });
    if (!out) return;
    const v = config.voices.find((x) => x.id === voice);
    const secs = out.pieces.reduce((n, p) => n + p.length, 0) / out.rate;
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T-]/g, '');
    setResult({
      url: URL.createObjectURL(wavBlob(out.pieces, out.rate)),
      name: `zen-voice-${v?.id || 'audio'}-${stamp}.wav`,
      meta: `${v?.name || 'Zen'} · ${speed.toFixed(2)}× · ${secs.toFixed(1)} s`,
    });
    say(out.cached ? 'Done. Ready instantly, it was made before.' : `Done in ${(out.ms / 1000).toFixed(1)} s.`);
  }

  async function preview(v) {
    if (busy === v.id) { stopAll(); return; }
    if (busy) return;
    playerRef.current?.pause();
    const out = await speak({ text: PREVIEW[v.gender] || PREVIEW.Female, voiceId: v.id, mode: v.id });
    if (out) say(`Previewing ${v.name}.`);
  }

  function pickVoice(id) {
    setVoice(id);
    store.set('voice', id);
  }

  function changeSpeed(value) {
    setSpeed(value);
    store.set('speed', String(value));
  }

  const over = input.length > maxChars;

  return (
    <PageShell
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Zen Voice' }]}
      title="Zen Voice"
      description="Turn Hinglish and Indian English text into natural speech."
      className="zen-voice-page"
    >
      {loadError ? (
        <section className="card zv-card">
          <p className="zv-status is-error" role="alert">{loadError}</p>
        </section>
      ) : (
        <>
          <section className="card zv-card" aria-labelledby="zv-voice-title">
            <h2 id="zv-voice-title" className="zv-card-title">Voice</h2>
            <div className="zv-voices" role="radiogroup" aria-label="Voice">
              {(config?.voices || []).map((v) => (
                <div key={v.id} className={`zv-voice${voice === v.id ? ' is-selected' : ''}`}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={voice === v.id}
                    className="zv-voice-pick"
                    onClick={() => pickVoice(v.id)}
                  >
                    <span className="zv-voice-name">{v.name}</span>
                    <span className="zv-voice-tag">{v.gender}</span>
                  </button>
                  <button
                    type="button"
                    className="zv-voice-play"
                    onClick={() => preview(v)}
                    disabled={Boolean(busy) && busy !== v.id}
                    aria-label={busy === v.id ? `Stop preview of ${v.name}` : `Preview ${v.name}`}
                    title={busy === v.id ? 'Stop' : `Preview ${v.name}`}
                  >
                    <PlayIcon stop={busy === v.id} />
                  </button>
                </div>
              ))}
              {!config && <p className="muted">Loading voices…</p>}
            </div>
          </section>

          <section className="card zv-card" aria-labelledby="zv-text-title">
            <h2 id="zv-text-title" className="zv-card-title">Text</h2>
            <textarea
              className="zv-text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); generate(); }
              }}
              placeholder={PLACEHOLDER}
              rows={7}
              aria-label="Text to read aloud"
            />
            <div className="zv-text-foot">
              <span className="muted">Tip: Ctrl + Enter to generate</span>
              <span className={`zv-count${over ? ' is-over' : ''}`}>{input.length} / {maxChars}</span>
            </div>

            <div className="zv-speed">
              <label htmlFor="zv-speed">Speed</label>
              <input
                id="zv-speed"
                type="range"
                min={speedRange.min}
                max={speedRange.max}
                step="0.05"
                value={speed}
                onChange={(e) => changeSpeed(Number(e.target.value))}
              />
              <span className="zv-speed-value">{speed.toFixed(2)}×</span>
              <button type="button" className="zv-link" onClick={() => changeSpeed(1)} disabled={speed === 1}>
                Normal
              </button>
            </div>

            <div className="zv-actions">
              <Button onClick={generate} disabled={!config || Boolean(busy)}>
                {busy === 'generate' ? 'Generating…' : 'Generate speech'}
              </Button>
              {busy && (
                <Button variant="secondary" onClick={stopAll}>Stop</Button>
              )}
              <p className={`zv-status${status.error ? ' is-error' : ''}`} aria-live="polite">{status.text}</p>
            </div>
          </section>

          {result && (
            <section className="card zv-card zv-result" aria-label="Result">
              <audio ref={playerRef} src={result.url} controls preload="auto" />
              <div className="zv-result-foot">
                <span className="muted">{result.meta}</span>
                <a className="btn secondary btn-compact" href={result.url} download={result.name}>Download WAV</a>
              </div>
            </section>
          )}

          <p className="zv-note muted">
            Runs on Tylo&apos;s own server; nothing is sent anywhere else. Recent audio is kept on the server for a
            short while so repeats play instantly. Voices: Indic Tiny TTS (CC BY 4.0), trained on AI4Bharat Rasa.
          </p>
        </>
      )}
    </PageShell>
  );
}
