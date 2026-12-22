import { useEffect, useId, useRef, useState } from 'react';
import { Mic, Send, Square } from 'lucide-react';
import { VOICE_STATES, ZEN_MAX_CHARS } from '../types/zenTypes.js';
import { detectPreferredBrowserEngine } from '../services/zenSpeechUtils.js';

function MicSvg() {
  return <Mic size={16} aria-hidden="true" />;
}

function SendSvg() {
  return <Send size={16} aria-hidden="true" />;
}

function StopSvg() {
  return <Square size={14} fill="currentColor" aria-hidden="true" />;
}

const VOICE_NOTICE_KEY = 'tylo_zen_voice_notice_v1';

function hasAcknowledgedVoiceNotice() {
  try {
    return window.localStorage.getItem(VOICE_NOTICE_KEY) === 'accepted';
  } catch {
    return false;
  }
}

function rememberVoiceNotice() {
  try {
    window.localStorage.setItem(VOICE_NOTICE_KEY, 'accepted');
  } catch {
    /* private mode: the notice simply shows again next time */
  }
}

function speechServiceName() {
  switch (detectPreferredBrowserEngine()) {
    case 'edge':
      return 'Microsoft';
    case 'chrome':
      return 'Google';
    case 'safari':
      return 'Apple';
    default:
      return 'your browser’s provider';
  }
}

function voiceStatusLabel(voiceState) {
  switch (voiceState) {
    case VOICE_STATES.LISTENING:
      return 'Listening (en-IN)…';
    case VOICE_STATES.PROCESSING:
      return 'Processing speech…';
    case VOICE_STATES.ERROR:
      return 'Voice error';
    default:
      return 'Voice ready';
  }
}

export default function ZenComposer({
  guest = false,
  inputRef,
  draft,
  onDraftChange,
  isSending,
  onSend,
  onStop,
  voice,
  voiceInputAllowed = true,
}) {
  const localRef = useRef(null);
  const textareaRef = inputRef || localRef;
  const [showVoiceNotice, setShowVoiceNotice] = useState(false);
  const voiceNoticeId = useId();

  const handleMicClick = () => {
    if (voice.voiceState === VOICE_STATES.LISTENING || !voice.isSupported || hasAcknowledgedVoiceNotice()) {
      voice.startListening();
      return;
    }
    setShowVoiceNotice(true);
  };

  const acceptVoiceNotice = () => {
    rememberVoiceNotice();
    setShowVoiceNotice(false);
    voice.startListening();
  };

  const dismissVoiceNotice = () => {
    setShowVoiceNotice(false);
    textareaRef.current?.focus();
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft, textareaRef]);

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter') return;
    if (event.shiftKey) return;
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (draft.trim() && !isSending) {
      onSend();
    }
  };

  const charCount = draft.length;
  const nearLimit = charCount >= ZEN_MAX_CHARS - 120;
  // The counter only matters for long messages; keep the composer quiet otherwise
  const showCount = charCount >= ZEN_MAX_CHARS * 0.8;
  const isListening = voice.voiceState === VOICE_STATES.LISTENING;
  const isProcessing = voice.voiceState === VOICE_STATES.PROCESSING;
  const showVoiceStatus = voice.voiceState !== VOICE_STATES.IDLE || Boolean(voice.livePreview) || Boolean(voice.voiceError);

  return (
    <div className="zen-composer">
      {showVoiceStatus ? (
        <div
          className={`zen-voice-banner zen-voice-banner--${voice.voiceState}`}
          role="status"
          aria-live="polite"
        >
          <div className="zen-voice-banner__head">
            <span className="zen-voice-banner__dot" aria-hidden="true" />
            <span className="zen-voice-banner__label">
              {voiceStatusLabel(voice.voiceState)}
            </span>
            {voice.voiceState === VOICE_STATES.ERROR ? (
              <button
                type="button"
                className="zen-voice-banner__dismiss"
                onClick={voice.clearVoiceError}
                aria-label="Dismiss voice error"
              >
                Dismiss
              </button>
            ) : null}
          </div>
          {voice.voiceError ? (
            <p className="zen-voice-banner__msg">{voice.voiceError}</p>
          ) : null}
          {voice.livePreview ? (
            <p className="zen-voice-banner__preview">“{voice.livePreview}”</p>
          ) : null}
        </div>
      ) : null}

      {showVoiceNotice && voiceInputAllowed ? (
        <div
          className="zen-voice-notice"
          role="region"
          aria-labelledby={`${voiceNoticeId}-title`}
        >
          <p id={`${voiceNoticeId}-title`} className="zen-voice-notice__title">
            Before you use voice input
          </p>
          <p className="zen-voice-notice__text">
            Your browser sends what you say to {speechServiceName()}&apos;s speech service to turn it
            into text. Please don&apos;t dictate patient details, phone numbers, Aadhaar or PAN numbers.
          </p>
          <div className="zen-voice-notice__actions">
            <button type="button" className="zen-voice-notice__btn" onClick={dismissVoiceNotice}>
              Cancel
            </button>
            <button
              type="button"
              className="zen-voice-notice__btn zen-voice-notice__btn--primary"
              onClick={acceptVoiceNotice}
            >
              Continue
            </button>
          </div>
        </div>
      ) : null}

      <div className="zen-composer__box">
        <textarea
          ref={textareaRef}
          className="zen-composer__input"
          rows={1}
          maxLength={ZEN_MAX_CHARS}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask me anything…"
          aria-label="Message Zen"
          aria-describedby="zen-composer-hint zen-char-count"
        />
        <div className="zen-composer__actions">
          {showCount ? (
            <span
              id="zen-char-count"
              className={`zen-char-count${nearLimit ? ' is-near-limit' : ''}`}
              aria-live="polite"
            >
              {charCount.toLocaleString()} / {ZEN_MAX_CHARS.toLocaleString()}
            </span>
          ) : (
            <span />
          )}

          <div className="zen-composer__buttons">
            {voiceInputAllowed ? (
              <button
                type="button"
                className={`zen-icon-action zen-mic-btn${isListening ? ' is-listening' : ''}${isProcessing ? ' is-processing' : ''}`}
                onClick={handleMicClick}
                aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                aria-pressed={isListening}
                disabled={!voice.isSupported}
                aria-expanded={showVoiceNotice || undefined}
                title={
                  !voice.isSupported
                    ? 'Voice input unavailable in this browser'
                    : isListening
                      ? 'Stop listening'
                      : 'Voice input (en-IN)'
                }
              >
                <MicSvg />
              </button>
            ) : null}
            {isSending && onStop ? (
              <button
                type="button"
                className="zen-send-btn is-stop"
                onClick={() => onStop()}
                aria-label="Stop generating"
                title="Stop generating"
              >
                <StopSvg />
              </button>
            ) : (
              <button
                type="button"
                className="zen-send-btn"
                onClick={() => onSend()}
                disabled={!draft.trim() || isSending}
                aria-label="Send message"
                title="Send (Enter) · New line (Shift + Enter)"
              >
                <SendSvg />
              </button>
            )}
          </div>
        </div>
      </div>
      <p id="zen-composer-hint" className="zen-composer__footnote">
        {guest
          ? 'Zen can make mistakes. It cannot see or change your records.'
          : 'Zen can make mistakes. It can only view data, never change it.'}
      </p>
    </div>
  );
}
