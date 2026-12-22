import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { currentAudioContext, streamSpeech } from '../../zenVoice/zenVoiceAudio.js';
import { AUDIO_STATES } from '../types/zenTypes.js';
import { useZenSpeechSynthesis } from './useZenSpeechSynthesis.js';

vi.mock('../../zenVoice/zenVoiceAudio.js', () => ({ streamSpeech: vi.fn(), currentAudioContext: vi.fn() }));

const KEY = 'tylo_zen_voice_uri';

function fakeLive({ played = 1 } = {}) {
  return { remaining: () => 0, played: () => played, stop: vi.fn() };
}

beforeEach(() => {
  const data = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  });
  const synth = { speak: vi.fn(), cancel: vi.fn(), pause: vi.fn(), resume: vi.fn(), getVoices: () => [], speaking: false, paused: false };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', function Utterance(text) { this.text = text; });
  const ctx = { state: 'running', suspend: vi.fn(async () => { ctx.state = 'suspended'; }), resume: vi.fn(async () => { ctx.state = 'running'; }) };
  currentAudioContext.mockReturnValue(ctx);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('Zen read-aloud with Tylo One voices', () => {
  it('defaults to Aditi and streams answers privately (never cached on the server)', async () => {
    streamSpeech.mockImplementation(async ({ onPlayer }) => { onPlayer(fakeLive()); return {}; });
    const { result } = renderHook(() => useZenSpeechSynthesis({ serverVoices: true }));
    expect(result.current.selectedVoiceURI).toBe('zen:aditi');
    expect(result.current.serverVoices.map((v) => v.name)).toEqual(['Aditi', 'Arjun']);

    act(() => { result.current.speak('m1', 'Your **camp** is ready.'); });
    expect(result.current.status).toBe(AUDIO_STATES.PLAYING);
    expect(streamSpeech.mock.calls[0][0]).toMatchObject({ text: 'Your camp is ready.', voice: 'aditi', speed: 1, store: false });
    await waitFor(() => expect(result.current.status).toBe(AUDIO_STATES.IDLE));
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
  });

  it('falls back to the browser voice when Zen Voice is busy or down', async () => {
    streamSpeech.mockRejectedValue(new Error('Zen Voice is busy'));
    const { result } = renderHook(() => useZenSpeechSynthesis({ serverVoices: true }));
    act(() => { result.current.speak('m1', 'Hello there.'); });
    await waitFor(() => expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1));
    expect(result.current.error).toBe('');
  });

  it('pauses and resumes by holding the audio, and Stop ends the request', async () => {
    let signal;
    streamSpeech.mockImplementation(({ onPlayer, signal: s }) => {
      signal = s;
      onPlayer(fakeLive());
      return new Promise(() => {}); // still streaming
    });
    const { result } = renderHook(() => useZenSpeechSynthesis({ serverVoices: true }));
    act(() => { result.current.speak('m1', 'A long answer.'); });
    act(() => { result.current.pause(); });
    expect(currentAudioContext().suspend).toHaveBeenCalled();
    expect(result.current.status).toBe(AUDIO_STATES.PAUSED);
    await act(async () => {});
    act(() => { result.current.resume(); });
    expect(currentAudioContext().resume).toHaveBeenCalled();
    expect(result.current.status).toBe(AUDIO_STATES.PLAYING);
    act(() => { result.current.stop(); });
    expect(signal.aborted).toBe(true);
    expect(result.current.status).toBe(AUDIO_STATES.IDLE);
  });

  it('remembers Automatic (browser voice) explicitly, and Arjun by id', () => {
    const { result, unmount } = renderHook(() => useZenSpeechSynthesis({ serverVoices: true }));
    act(() => { result.current.setSelectedVoiceURI(''); });
    expect(localStorage.getItem(KEY)).toBe('auto');
    unmount();
    expect(renderHook(() => useZenSpeechSynthesis({ serverVoices: true })).result.current.selectedVoiceURI).toBe('');
    localStorage.setItem(KEY, 'zen:arjun');
    expect(renderHook(() => useZenSpeechSynthesis({ serverVoices: true })).result.current.selectedVoiceURI).toBe('zen:arjun');
  });

  it('guest Zen (no Tylo One voices) keeps the browser voice and never calls Zen Voice', () => {
    localStorage.setItem(KEY, 'zen:aditi');
    const { result } = renderHook(() => useZenSpeechSynthesis());
    expect(result.current.selectedVoiceURI).toBe('');
    expect(result.current.serverVoices).toEqual([]);
    act(() => { result.current.speak('m1', 'Hello.'); });
    expect(streamSpeech).not.toHaveBeenCalled();
    expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
  });
});
