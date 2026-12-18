import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VOICE_STATES } from '../types/zenTypes.js';

function getRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function mapRecognitionError(code) {
  switch (String(code || '')) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow access in your browser.';
    case 'audio-capture':
      return 'No microphone was detected. Check your audio input device.';
    case 'no-speech':
      return 'No speech detected. Try speaking closer to the microphone.';
    case 'network':
      return 'Speech recognition hit a network error. Please try again.';
    default:
      return 'Could not recognize speech. Please try again.';
  }
}

/**
 * Browser SpeechRecognition hook (`en-IN` locale, webkit-prefixed fallback).
 * Requests microphone access ONLY when `startListening()` is called by user interaction.
 */
export function useZenSpeechRecognition({ onTranscript, locale = 'en-IN' } = {}) {
  const isSupported = Boolean(getRecognitionConstructor());
  const [voiceState, setVoiceState] = useState(VOICE_STATES.IDLE);
  const [livePreview, setLivePreview] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);
  const intentionalStopRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const voiceStateRef = useRef(voiceState);

  onTranscriptRef.current = onTranscript;
  voiceStateRef.current = voiceState;

  const cleanupInstance = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    rec.onstart = null;
    rec.onaudiostart = null;
    rec.onspeechend = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    recognitionRef.current = null;
  }, []);

  const abortListening = useCallback(() => {
    intentionalStopRef.current = true;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      cleanupInstance();
    }
    setLivePreview('');
    setVoiceError('');
    setVoiceState(VOICE_STATES.IDLE);
  }, [cleanupInstance]);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) {
      setVoiceState(VOICE_STATES.IDLE);
      return;
    }
    intentionalStopRef.current = true;
    setVoiceState(VOICE_STATES.PROCESSING);
    try {
      rec.stop();
    } catch {
      abortListening();
    }
  }, [abortListening]);

  const startListening = useCallback(() => {
    const SpeechRec = getRecognitionConstructor();
    if (!SpeechRec) {
      setVoiceError('Voice input is not supported in this browser.');
      setVoiceState(VOICE_STATES.ERROR);
      return false;
    }

    if (voiceStateRef.current === VOICE_STATES.LISTENING) {
      stopListening();
      return true;
    }

    abortListening();
    intentionalStopRef.current = false;
    setVoiceError('');
    setLivePreview('');

    let rec;
    try {
      rec = new SpeechRec();
    } catch {
      setVoiceError('Could not initialize speech recognition.');
      setVoiceState(VOICE_STATES.ERROR);
      return false;
    }

    rec.lang = locale;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;

    rec.onstart = () => {
      setVoiceState(VOICE_STATES.LISTENING);
    };

    rec.onspeechend = () => {
      setVoiceState((prev) =>
        prev === VOICE_STATES.LISTENING ? VOICE_STATES.PROCESSING : prev,
      );
    };

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex || 0; i < (event.results?.length || 0); i += 1) {
        const result = event.results[i];
        const piece = String(result?.[0]?.transcript || '');
        if (!piece) continue;
        if (result.isFinal) {
          finalChunk += piece;
        } else {
          interim += piece;
        }
      }
      if (finalChunk.trim()) {
        onTranscriptRef.current?.(finalChunk.trim());
      }
      setLivePreview(interim.trim());
    };

    rec.onerror = (event) => {
      const code = event?.error;
      if (code === 'aborted' && intentionalStopRef.current) {
        setLivePreview('');
        setVoiceState(VOICE_STATES.IDLE);
        return;
      }
      setLivePreview('');
      setVoiceError(mapRecognitionError(code));
      setVoiceState(VOICE_STATES.ERROR);
    };

    rec.onend = () => {
      const hadError = voiceStateRef.current === VOICE_STATES.ERROR;
      cleanupInstance();
      setLivePreview('');
      if (!hadError) {
        setVoiceState(VOICE_STATES.IDLE);
      }
      intentionalStopRef.current = false;
    };

    try {
      setVoiceState(VOICE_STATES.LISTENING);
      rec.start();
      return true;
    } catch {
      cleanupInstance();
      setVoiceError('Unable to start voice input. Check microphone permissions.');
      setVoiceState(VOICE_STATES.ERROR);
      return false;
    }
  }, [abortListening, cleanupInstance, locale, stopListening]);

  const clearVoiceError = useCallback(() => {
    setVoiceError('');
    setVoiceState((prev) => (prev === VOICE_STATES.ERROR ? VOICE_STATES.IDLE : prev));
  }, []);

  useEffect(() => () => {
    abortListening();
  }, [abortListening]);

  return useMemo(
    () => ({
      isSupported,
      voiceState,
      livePreview,
      voiceError,
      startListening,
      stopListening,
      abortListening,
      clearVoiceError,
    }),
    [
      abortListening,
      clearVoiceError,
      isSupported,
      livePreview,
      startListening,
      stopListening,
      voiceError,
      voiceState,
    ],
  );
}
