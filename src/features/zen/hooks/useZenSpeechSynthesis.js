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

function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

const VOICE_PREF_KEY = 'tylo_zen_voice_uri';

function readSavedVoiceURI() {
  try {
    return window.localStorage.getItem(VOICE_PREF_KEY) || '';
  } catch {
    return '';
  }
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
export function useZenSpeechSynthesis() {
  const isSupported = isSpeechSynthesisSupported();
  const [voices, setVoices] = useState(() => readSortedVoices());
  const [selectedVoiceURI, setSelectedVoiceURIState] = useState(readSavedVoiceURI);
  // Remember the user's voice choice across reloads ('' = Auto)
  const setSelectedVoiceURI = useCallback((uri) => {
    const next = String(uri || '');
    setSelectedVoiceURIState(next);
    try {
      if (next) window.localStorage.setItem(VOICE_PREF_KEY, next);
      else window.localStorage.removeItem(VOICE_PREF_KEY);
    } catch {
      /* private mode: choice lasts for this session only */
    }
  }, []);
  const [status, setStatus] = useState(AUDIO_STATES.IDLE);
  const [activeMessageId, setActiveMessageId] = useState(null);
  const [error, setError] = useState('');
  const utteranceSeqRef = useRef(0);
  const activeUtteranceRef = useRef(null);

  const activeVoice = useMemo(
    () => pickBestSpeechVoice(voices, selectedVoiceURI),
    [voices, selectedVoiceURI],
  );

  // Sync dynamic voices from Chrome / Safari / iOS getVoices + voiceschanged
  useEffect(() => {
    if (!isSupported) return undefined;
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
  }, [isSupported]);

  const stop = useCallback(() => {
    utteranceSeqRef.current += 1;
    activeUtteranceRef.current = null;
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
  }, []);

  const clearError = useCallback(() => {
    setError('');
    setStatus((prev) => (prev === AUDIO_STATES.ERROR ? AUDIO_STATES.IDLE : prev));
  }, []);

  const speak = useCallback(
    (messageId, rawText) => {
      const spokenText = cleanTextForSpeech(rawText);
      if (!spokenText) return false;
      if (!isSpeechSynthesisSupported()) {
        setError('Voice playback is unavailable in this browser.');
        setStatus(AUDIO_STATES.ERROR);
        return false;
      }

      const seq = ++utteranceSeqRef.current;
      activeUtteranceRef.current = null;
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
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
    },
    [selectedVoiceURI, voices],
  );

  const testVoice = useCallback(() => {
    if (
      activeMessageId === ZEN_VOICE_TEST_ID &&
      (status === AUDIO_STATES.PLAYING || status === AUDIO_STATES.PAUSED)
    ) {
      stop();
      return false;
    }
    return speak(ZEN_VOICE_TEST_ID, ZEN_VOICE_TEST_SAMPLE);
  }, [activeMessageId, speak, status, stop]);

  const pause = useCallback(() => {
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
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }, []);

  return useMemo(
    () => ({
      isSupported,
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
      clearError,
      error,
      isSupported,
      pause,
      resume,
      selectedVoiceURI,
      setSelectedVoiceURI,
      speak,
      status,
      stop,
      testVoice,
      voices,
    ],
  );
}
