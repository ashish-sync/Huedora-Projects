import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AUDIO_STATES } from '../types/zenTypes.js';
import {
  DEFAULT_SPEECH_PITCH,
  DEFAULT_SPEECH_RATE,
  ZEN_VOICE_TEST_ID,
  ZEN_VOICE_TEST_SAMPLE,
  cleanTextForSpeech,
  pickBestSpeechVoice,
  sortSpeechVoices,
  splitTextForSpeech,
} from '../services/zenSpeechUtils.js';
import { currentAudioContext, streamSpeech } from '../../zenVoice/zenVoiceAudio.js';

function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

const VOICE_PREF_KEY = 'tylo_zen_voice_uri';

/**
 * Tylo One's own voices from Zen Voice (made on Tylo's server, needs the Tylo One login).
 * Only the signed-in app offers them; guest Zen keeps the browser's voices.
 */
export const ZEN_SERVER_VOICES = [
  { uri: 'zen:aditi', id: 'aditi', name: 'Aditi', gender: 'Female' },
  { uri: 'zen:arjun', id: 'arjun', name: 'Arjun', gender: 'Male' },
];
const DEFAULT_SERVER_VOICE = 'zen:aditi';
/** Saved when someone picks Automatic (browser voice) while Tylo One voices are offered. */
const AUTO_PREF = 'auto';
/** Zen Voice takes up to 3000 characters; longer answers are cut at a sentence end. */
const SERVER_MAX_CHARS = 2900;
const SERVER_SAMPLE = {
  Female: 'Namaste! Main Zen hoon, aapka Tylo One assistant. Bataiye, aaj main aapki kya madad kar sakti hoon?',
  Male: 'Namaste! Main Zen hoon, aapka Tylo One assistant. Bataiye, aaj main aapki kya madad kar sakta hoon?',
};

function readSavedVoiceURI(serverVoices) {
  let saved = null;
  try {
    saved = window.localStorage.getItem(VOICE_PREF_KEY);
  } catch {
    /* private mode */
  }
  if (saved === AUTO_PREF) return '';
  if (saved && saved.startsWith('zen:')) {
    return serverVoices && ZEN_SERVER_VOICES.some((v) => v.uri === saved) ? saved : '';
  }
  if (saved) return saved;
  return serverVoices ? DEFAULT_SERVER_VOICE : '';
}

function fitForServer(text) {
  if (text.length <= SERVER_MAX_CHARS) return text;
  const cut = text.slice(0, SERVER_MAX_CHARS);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '), cut.lastIndexOf('\n'));
  return end > 200 ? cut.slice(0, end + 1) : cut;
}

function readSortedVoices() {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    const raw = window.speechSynthesis?.getVoices?.() || [];
    return sortSpeechVoices(raw);
  } catch {
    return [];
  }
}

/**
 * Browser-native speechSynthesis hook with:
 * - Dynamic `getVoices()` + `voiceschanged` discovery (Chrome & Safari / mobile safe)
 * - Automatic choice of a built-in female English voice (en-IN preferred), else the system default English voice
 * - Markdown/URL sanitization & natural pauses
 * - Play, Pause, Resume, Stop, overlap cancellation, and Test Voice preview
 */
export function useZenSpeechSynthesis({ serverVoices = false } = {}) {
  const browserSupported = isSpeechSynthesisSupported();
  const isSupported = browserSupported || serverVoices;
  const [voices, setVoices] = useState(() => readSortedVoices());
  const [selectedVoiceURI, setSelectedVoiceURIState] = useState(() => readSavedVoiceURI(serverVoices));
  // Remember the user's voice choice across reloads ('' = Auto)
  const setSelectedVoiceURI = useCallback((uri) => {
    const next = String(uri || '');
    setSelectedVoiceURIState(next);
    try {
      if (next) window.localStorage.setItem(VOICE_PREF_KEY, next);
      // With Tylo One voices on offer, "nothing saved" means Aditi, so Automatic is saved explicitly
      else if (serverVoices) window.localStorage.setItem(VOICE_PREF_KEY, AUTO_PREF);
      else window.localStorage.removeItem(VOICE_PREF_KEY);
    } catch {
      /* private mode: choice lasts for this session only */
    }
  }, [serverVoices]);
  const [status, setStatus] = useState(AUDIO_STATES.IDLE);
  const [activeMessageId, setActiveMessageId] = useState(null);
  const [error, setError] = useState('');
  const utteranceSeqRef = useRef(0);
  const activeUtteranceRef = useRef(null);
  /** The Zen Voice playback in progress: { controller, live, timer }. */
  const serverRef = useRef(null);

  const activeVoice = useMemo(
    () => pickBestSpeechVoice(voices, selectedVoiceURI),
    [voices, selectedVoiceURI],
  );

  // Sync dynamic voices from Chrome / Safari / iOS getVoices + voiceschanged
  useEffect(() => {
    if (!browserSupported) return undefined;
    const synth = window.speechSynthesis;
    if (!synth) return undefined;

    const refreshVoices = () => {
      const next = readSortedVoices();
      setVoices(next);
    };

    refreshVoices();

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => synth.removeEventListener('voiceschanged', refreshVoices);
    }

    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = refreshVoices;
    return () => {
      if (synth.onvoiceschanged === refreshVoices) {
        synth.onvoiceschanged = prevHandler || null;
      }
    };
  }, [browserSupported]);

  /** Ends any Zen Voice playback: stops the request and the sound, and un-pauses the audio. */
  const endServer = useCallback(() => {
    const cur = serverRef.current;
    if (!cur) return;
    serverRef.current = null;
    clearTimeout(cur.timer);
    cur.controller.abort();
    cur.live?.stop();
    const ctx = currentAudioContext();
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  }, []);

  const stop = useCallback(() => {
    utteranceSeqRef.current += 1;
    activeUtteranceRef.current = null;
    endServer();
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    setActiveMessageId(null);
    setStatus(AUDIO_STATES.IDLE);
    setError('');
  }, [endServer]);

  const clearError = useCallback(() => {
    setError('');
    setStatus((prev) => (prev === AUDIO_STATES.ERROR ? AUDIO_STATES.IDLE : prev));
  }, []);

  const speak = useCallback(
    (messageId, rawText) => {
      const spokenText = cleanTextForSpeech(rawText);
      if (!spokenText) return false;

      const seq = ++utteranceSeqRef.current;
      activeUtteranceRef.current = null;
      endServer();
      if (isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* ignore */
        }
      }

      const serverVoice =
        serverVoices && selectedVoiceURI.startsWith('zen:') ? selectedVoiceURI.slice(4) : '';
      if (!serverVoice) return speakWithBrowser();

      // Tylo One voice: stream from Zen Voice and play while the rest is made.
      setError('');
      setActiveMessageId(messageId);
      setStatus(AUDIO_STATES.PLAYING);
      const cur = { controller: new AbortController(), live: null, timer: null };
      serverRef.current = cur;
      const mine = () => serverRef.current === cur && utteranceSeqRef.current === seq;
      const finish = () => {
        if (!mine()) return;
        serverRef.current = null;
        setActiveMessageId(null);
        setStatus(AUDIO_STATES.IDLE);
      };
      // Done once every queued piece has played (time stands still while paused).
      const waitForEnd = () => {
        if (!mine()) return;
        const ctx = currentAudioContext();
        const left = cur.live && ctx ? cur.live.remaining() : 0;
        if (!left || (ctx.state === 'running' && left <= 0.05)) finish();
        else cur.timer = setTimeout(waitForEnd, 200);
      };
      streamSpeech({
        text: fitForServer(spokenText),
        voice: serverVoice,
        speed: 1,
        store: false, // answers can hold names and numbers: never kept on the server
        signal: cur.controller.signal,
        onPlayer: (live) => {
          cur.live = live;
        },
      }).then(waitForEnd, (err) => {
        if (!mine() || err?.name === 'AbortError') return;
        // Part of the answer already played: let that finish rather than starting over.
        if (cur.live?.played()) {
          waitForEnd();
          return;
        }
        // Zen Voice busy, down or not allowed for this account: use this browser's voice instead.
        serverRef.current = null;
        speakWithBrowser();
      });
      return true;

      function speakWithBrowser() {
        if (!isSpeechSynthesisSupported()) {
          setActiveMessageId(null);
          setError('Voice playback is unavailable in this browser.');
          setStatus(AUDIO_STATES.ERROR);
          return false;
        }

        // Refresh voices right before speaking (handles Safari lazy voice hydration)
        const latestVoices = readSortedVoices();
        if (latestVoices.length && latestVoices.length !== voices.length) {
          setVoices(latestVoices);
        }
        const chosenVoice = pickBestSpeechVoice(
          latestVoices.length ? latestVoices : voices,
          selectedVoiceURI,
        );

        setError('');
        setActiveMessageId(messageId);
        setStatus(AUDIO_STATES.PLAYING);

        const Utterance = window.SpeechSynthesisUtterance;
        // Long replies are spoken as a chain of sentence-sized utterances (Chrome cuts
        // network voices off after ~15s of continuous speech).
        const chunks = splitTextForSpeech(spokenText);

        const failStart = () => {
          if (utteranceSeqRef.current === seq) {
            activeUtteranceRef.current = null;
            setActiveMessageId(null);
            setStatus(AUDIO_STATES.ERROR);
            setError('Voice playback could not start.');
          }
        };

        const speakChunk = (index) => {
          const utterance = new Utterance(chunks[index]);
          utterance.rate = DEFAULT_SPEECH_RATE;
          utterance.pitch = DEFAULT_SPEECH_PITCH;
          utterance.volume = 1;
          utterance.lang = chosenVoice?.lang || 'en-IN';
          if (chosenVoice) {
            utterance.voice = chosenVoice;
          }

          // Keep strong reference during playback (prevents Safari GC dropping listeners)
          activeUtteranceRef.current = utterance;

          utterance.onpause = () => {
            if (utteranceSeqRef.current !== seq) return;
            setStatus(AUDIO_STATES.PAUSED);
          };

          utterance.onresume = () => {
            if (utteranceSeqRef.current !== seq) return;
            setStatus(AUDIO_STATES.PLAYING);
          };

          utterance.onend = () => {
            if (utteranceSeqRef.current !== seq) return;
            if (index + 1 < chunks.length) {
              try {
                speakChunk(index + 1);
              } catch {
                failStart();
              }
              return;
            }
            activeUtteranceRef.current = null;
            setActiveMessageId(null);
            setStatus(AUDIO_STATES.IDLE);
          };

          utterance.onerror = (event) => {
            if (utteranceSeqRef.current !== seq) return;
            activeUtteranceRef.current = null;
            const errCode = String(event?.error || '');
            if (errCode === 'canceled' || errCode === 'interrupted') {
              setActiveMessageId(null);
              setStatus(AUDIO_STATES.IDLE);
              return;
            }
            setActiveMessageId(null);
            setStatus(AUDIO_STATES.ERROR);
            setError('Voice playback failed. You can continue using text chat normally.');
          };

          window.speechSynthesis.speak(utterance);
        };

        try {
          speakChunk(0);
          return true;
        } catch {
          failStart();
          return false;
        }
      }
    },
    [endServer, selectedVoiceURI, serverVoices, voices],
  );

  const testVoice = useCallback(() => {
    if (
      activeMessageId === ZEN_VOICE_TEST_ID &&
      (status === AUDIO_STATES.PLAYING || status === AUDIO_STATES.PAUSED)
    ) {
      stop();
      return false;
    }
    const serverVoice = serverVoices && ZEN_SERVER_VOICES.find((v) => v.uri === selectedVoiceURI);
    return speak(ZEN_VOICE_TEST_ID, serverVoice ? SERVER_SAMPLE[serverVoice.gender] : ZEN_VOICE_TEST_SAMPLE);
  }, [activeMessageId, selectedVoiceURI, serverVoices, speak, status, stop]);

  const pause = useCallback(() => {
    if (serverRef.current) {
      const ctx = currentAudioContext();
      if (ctx?.state === 'running') {
        ctx.suspend().catch(() => {});
        setStatus(AUDIO_STATES.PAUSED);
      }
      return;
    }
    if (!isSpeechSynthesisSupported()) return;
    try {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        setStatus(AUDIO_STATES.PAUSED);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const resume = useCallback(() => {
    if (serverRef.current) {
      const ctx = currentAudioContext();
      if (ctx?.state === 'suspended') {
        ctx.resume().catch(() => {});
        setStatus(AUDIO_STATES.PLAYING);
      }
      return;
    }
    if (!isSpeechSynthesisSupported()) return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setStatus(AUDIO_STATES.PLAYING);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => () => {
    utteranceSeqRef.current += 1;
    activeUtteranceRef.current = null;
    endServer();
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }, [endServer]);

  return useMemo(
    () => ({
      isSupported,
      browserSupported,
      serverVoices: serverVoices ? ZEN_SERVER_VOICES : [],
      voices,
      selectedVoiceURI,
      setSelectedVoiceURI,
      activeVoice,
      status,
      activeMessageId,
      isTestingVoice:
        activeMessageId === ZEN_VOICE_TEST_ID &&
        (status === AUDIO_STATES.PLAYING || status === AUDIO_STATES.PAUSED),
      error,
      clearError,
      speak,
      testVoice,
      pause,
      resume,
      stop,
    }),
    [
      activeMessageId,
      activeVoice,
      browserSupported,
      clearError,
      error,
      isSupported,
      pause,
      resume,
      selectedVoiceURI,
      serverVoices,
      setSelectedVoiceURI,
      speak,
      status,
      stop,
      testVoice,
      voices,
    ],
  );
}
