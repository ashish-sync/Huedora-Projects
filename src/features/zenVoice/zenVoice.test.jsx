import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { api } from '../../shared/api.js';
import { readFrames, wavBlob, streamSpeech } from './zenVoiceAudio.js';
import ZenVoicePage from './ZenVoicePage.jsx';

vi.mock('../../shared/api.js', () => ({ api: vi.fn(), apiFetch: vi.fn() }));
vi.mock('./zenVoiceAudio.js', async (orig) => ({ ...(await orig()), streamSpeech: vi.fn() }));
vi.mock('../../components/ui/PageShell.jsx', () => ({
  default: ({ title, children }) => <main><h1>{title}</h1>{children}</main>,
}));

const STATUS = {
  data: {
    available: true,
    voices: [{ id: 'aditi', name: 'Aditi', gender: 'Female' }, { id: 'arjun', name: 'Arjun', gender: 'Male' }],
    speed: { min: 0.5, max: 2, default: 1 },
    maxChars: 3000,
  },
};

function frame(type, payload) {
  const out = new Uint8Array(5 + payload.length);
  out[0] = type.charCodeAt(0);
  new DataView(out.buffer).setUint32(1, payload.length, true);
  out.set(payload, 5);
  return out;
}

function streamOf(...chunks) {
  return new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(x)); c.close(); } });
}

beforeEach(() => {
  const data = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe('zenVoiceAudio', () => {
  it('reads frames even when they arrive split across chunks', async () => {
    const all = new Uint8Array([...frame('Q', new TextEncoder().encode('{"position":0}')), ...frame('A', new Uint8Array([1, 0, 2, 0]))]);
    const seen = [];
    await readFrames(streamOf(all.slice(0, 3), all.slice(3, 12), all.slice(12)), (t, p) => seen.push([t, [...p]]));
    expect(seen.map(([t]) => t)).toEqual(['Q', 'A']);
    expect(seen[1][1]).toEqual([1, 0, 2, 0]);
  });

  it('builds a 16-bit mono WAV of the right size', async () => {
    const blob = wavBlob([new Int16Array([1, 2, 3]), new Int16Array([4])], 24000);
    const view = new DataView(await blob.arrayBuffer());
    expect(blob.size).toBe(44 + 8);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(8);
  });
});

describe('ZenVoicePage', () => {
  it('lists the voices from the server and remembers the choice', async () => {
    api.mockResolvedValue(STATUS);
    render(<ZenVoicePage />);
    expect((await screen.findByRole('radio', { name: /Aditi/ })).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Arjun/ }));
    expect(screen.getByRole('radio', { name: /Arjun/ }).getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('tylo.zenVoice.voice')).toBe('arjun');
    expect(api).toHaveBeenCalledWith('/zen-voice/status');
  });

  it('asks for text before generating, then sends text, voice and speed', async () => {
    api.mockResolvedValue(STATUS);
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:zen');
    globalThis.URL.revokeObjectURL = vi.fn();
    streamSpeech.mockResolvedValue({ pieces: [new Int16Array(24000)], rate: 24000, cached: false });
    render(<ZenVoicePage />);
    await screen.findByRole('radio', { name: /Aditi/ });
    fireEvent.click(screen.getByRole('button', { name: 'Generate speech' }));
    expect(await screen.findByText('Please type some text first.')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 0)); // let the button's double-click guard settle
    expect(streamSpeech).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Text to read aloud'), { target: { value: 'Kal ki meeting 11 baje hai' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate speech' }));
    await waitFor(() => expect(streamSpeech).toHaveBeenCalled());
    expect(streamSpeech.mock.calls[0][0]).toMatchObject({ text: 'Kal ki meeting 11 baje hai', voice: 'aditi', speed: 1 });
    expect((await screen.findByRole('link', { name: 'Download WAV' })).getAttribute('href')).toBe('blob:zen');
  });

  it('says so when Zen Voice is not running', async () => {
    api.mockRejectedValue(new Error('Zen Voice is not running on this server right now.'));
    render(<ZenVoicePage />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/not running/);
  });
});
