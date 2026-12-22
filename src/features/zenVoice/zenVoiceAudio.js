// Zen Voice audio: asks the server for speech, plays it while it is being made,
// and keeps the pieces so the whole clip can be replayed and downloaded.
import { apiFetch } from '../../shared/api.js';

let audioCtx = null;

/** The shared audio context, if one exists, without creating or resuming it. */
export function currentAudioContext() {
  return audioCtx;
}

/** Created inside a click, so iPhone and Safari allow sound. */
export function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  audioCtx ||= new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/** Plays 16-bit PCM pieces back to back as they arrive. */
export function livePlayer(ctx, rate) {
  let at = 0;
  const nodes = [];
  return {
    push(int16) {
      if (!int16.length) return;
      const buf = ctx.createBuffer(1, int16.length, rate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < int16.length; i += 1) ch[i] = int16[i] / 32768;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      at = Math.max(at, ctx.currentTime + 0.06);
      src.start(at);
      at += buf.duration;
      nodes.push(src);
    },
    remaining: () => Math.max(0, at - ctx.currentTime),
    played: () => nodes.length,
    stop() {
      for (const n of nodes) {
        try { n.stop(); } catch { /* not started yet */ }
      }
    },
  };
}

/** 16-bit mono WAV from PCM pieces. */
export function wavBlob(pieces, rate) {
  const samples = pieces.reduce((n, p) => n + p.length, 0);
  const head = new DataView(new ArrayBuffer(44));
  const str = (o, s) => [...s].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); head.setUint32(4, 36 + samples * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true);
  head.setUint16(34, 16, true); str(36, 'data'); head.setUint32(40, samples * 2, true);
  return new Blob([head, ...pieces], { type: 'audio/wav' });
}

/** Server frames: 1-byte type, 4-byte little-endian length, payload. */
export async function readFrames(body, onFrame) {
  const reader = body.getReader();
  let buf = new Uint8Array(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const next = new Uint8Array(buf.length + value.length);
    next.set(buf);
    next.set(value, buf.length);
    buf = next;
    while (buf.length >= 5) {
      const len = new DataView(buf.buffer, buf.byteOffset + 1, 4).getUint32(0, true);
      if (buf.length < 5 + len) break;
      onFrame(String.fromCharCode(buf[0]), buf.slice(5, 5 + len));
      buf = buf.slice(5 + len);
    }
  }
}

const text = (bytes) => new TextDecoder().decode(bytes);

/**
 * Streams speech and plays it live.
 * @param {{text: string, voice: string, speed: number, signal: AbortSignal, store?: boolean,
 *          onStatus: (msg: string) => void, onPlayer: (player) => void}} req
 *   store: false for private text (assistant answers): the server never caches that audio.
 * @returns {Promise<{pieces: Int16Array[], rate: number, cached: boolean}>}
 */
export async function streamSpeech({ text: input, voice, speed, signal, store, onStatus, onPlayer }) {
  const ctx = getAudioContext();
  const res = await apiFetch('/zen-voice/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: input, voice, speed, ...(store === false ? { store: false } : {}) }),
    signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || 'Zen Voice could not make this audio. Please try again.');
  }
  const rate = Number(res.headers.get('X-Sample-Rate')) || 24000;
  const live = livePlayer(ctx, rate);
  onPlayer?.(live);
  const pieces = [];
  let cached = false;
  let failed = null;
  onStatus?.('Starting…');
  await readFrames(res.body, (type, payload) => {
    if (type === 'Q') {
      const { position, waking } = JSON.parse(text(payload));
      if (waking) onStatus?.('Waking Zen Voice up, a few seconds…');
      else onStatus?.(position > 0 ? `Waiting for your turn (${position} ahead)…` : 'Making audio…');
    } else if (type === 'A') {
      const pcm = new Int16Array(payload.buffer, payload.byteOffset, payload.byteLength / 2);
      pieces.push(pcm);
      live.push(pcm);
      onStatus?.('Playing while the rest is made…');
    } else if (type === 'D') {
      cached = Boolean(JSON.parse(text(payload)).cached);
    } else if (type === 'E') {
      failed = text(payload);
    }
  });
  if (failed) throw new Error(failed);
  if (!pieces.length) throw new Error('There was nothing to read in that text.');
  return { pieces, rate, cached, live };
}
