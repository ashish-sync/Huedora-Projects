import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Volume1, X } from 'lucide-react';
import { useZen } from '../ZenContext.jsx';
import ZenIcon from './ZenIcon.jsx';
import ZenMessageList from './ZenMessageList.jsx';
import ZenComposer from './ZenComposer.jsx';
import '../zen.css';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), textarea:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function CloseSvg() {
  return <X size={18} aria-hidden="true" />;
}

function NewChatSvg() {
  return <Plus size={14} aria-hidden="true" />;
}

function SpeakerSvg() {
  return <Volume1 size={14} aria-hidden="true" />;
}

export default function ZenDrawer() {
  const {
    drawerId,
    launcherRef,
    isOpen,
    closeDrawer,
    messages,
    draft,
    setDraft,
    isSending,
    error,
    clearError,
    lastFailedPrompt,
    sendPrompt,
    loadBrief,
    retryLastPrompt,
    stopGenerating,
    clearSession,
    routeContext,
    userFirstName,
    aiMode,
    voiceInputAllowed,
    voice,
    audio,
  } = useZen();

  const titleId = useId();
  const drawerRef = useRef(null);
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const voiceMenuRef = useRef(null);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const voiceMenuId = useId();

  // Close the voice menu on outside clicks and whenever the drawer closes
  useEffect(() => {
    if (!isOpen) setVoiceMenuOpen(false);
  }, [isOpen]);
  useEffect(() => {
    if (!voiceMenuOpen) return undefined;
    const onDown = (event) => {
      if (!voiceMenuRef.current?.contains(event.target)) setVoiceMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [voiceMenuOpen]);

  // Focus management: focus composer on open, restore previous focus on close
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const active = document.activeElement;
      const isMeaningfulFocus =
        active &&
        active !== document.body &&
        active !== document.documentElement &&
        !drawerRef.current?.contains(active);
      previousFocusRef.current = isMeaningfulFocus ? active : launcherRef.current;
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (drawerRef.current?.contains(document.activeElement)) {
        document.activeElement?.blur?.();
      }
      const returnTarget = previousFocusRef.current || launcherRef.current;
      if (returnTarget && typeof returnTarget.focus === 'function') {
        returnTarget.focus();
      }
      previousFocusRef.current = null;
    }

    return undefined;
  }, [isOpen, launcherRef]);

  // Flag the open drawer on <body> so other floating UI (e.g. the Messages FAB) can step aside
  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.classList.add('zen-is-open');
    return () => document.body.classList.remove('zen-is-open');
  }, [isOpen]);

  // Escape-to-close and Tab focus trap while the (modal) drawer is open
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        // Leave Escape to anything that already handled it, or to another modal the user
        // is working in (focus is inside it, not inside Zen)
        if (event.defaultPrevented) return;
        const active = document.activeElement;
        if (
          active &&
          !drawerRef.current?.contains(active) &&
          active.closest?.('[role="dialog"][aria-modal="true"]')
        ) {
          return;
        }
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== 'Tab') return;
      const drawer = drawerRef.current;
      if (!drawer) return;
      const focusables = Array.from(drawer.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.closest('[hidden], [aria-hidden="true"]'),
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!drawer.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeDrawer]);

  return (
    <>
      <div
        className={`zen-backdrop${isOpen ? ' is-open' : ''}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <aside
        ref={drawerRef}
        id={drawerId}
        className={`zen-drawer${isOpen ? ' is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!isOpen}
      >
        <header className="zen-drawer__header">
          <div className="zen-drawer__brand">
            <span className="zen-drawer__badge" aria-hidden="true">
              <ZenIcon size={22} />
            </span>
            <div className="zen-drawer__titles">
              <div className="zen-drawer__title-row">
                <h2 id={titleId} className="zen-drawer__title">
                  Zen
                </h2>
                {aiMode !== 'live' && !routeContext?.guest ? (
                  <span
                    className="zen-preview-badge"
                    title="Zen is in preview: replies are built-in guidance, not live answers about your data"
                  >
                    Preview
                  </span>
                ) : null}
              </div>
              <span className="zen-drawer__context">{routeContext?.module || 'Workspace'}</span>
            </div>
          </div>

          <div className="zen-drawer__controls">
            {messages.length ? (
              <button
                type="button"
                className="zen-new-chat-btn"
                onClick={() => {
                  clearSession();
                  inputRef.current?.focus();
                }}
                aria-label="New Chat"
                title="Start a new chat"
              >
                <NewChatSvg />
                <span>New chat</span>
              </button>
            ) : null}
            <div className="zen-voice-menu" ref={voiceMenuRef}>
              <button
                type="button"
                className={`zen-close-btn zen-voice-menu__toggle${voiceMenuOpen ? ' is-active' : ''}`}
                onClick={() => setVoiceMenuOpen((v) => !v)}
                aria-label="Voice settings"
                title="Voice settings"
                aria-expanded={voiceMenuOpen}
                aria-controls={voiceMenuOpen ? voiceMenuId : undefined}
              >
                <SpeakerSvg />
              </button>
              {voiceMenuOpen ? (
                <div
                  id={voiceMenuId}
                  className="zen-voice-menu__panel"
                  role="group"
                  aria-label="Voice playback preferences"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setVoiceMenuOpen(false);
                      voiceMenuRef.current?.querySelector('button')?.focus();
                    }
                  }}
                >
                  <p className="zen-voice-menu__title">Read-aloud voice</p>
                  <p className="zen-voice-menu__help">Used when you press Play on a reply.</p>
                  {audio.isSupported ? (
                    <>
                      <select
                        className="zen-voice-select"
                        aria-label="Select Zen voice"
                        value={audio.selectedVoiceURI}
                        onChange={(e) => audio.setSelectedVoiceURI(e.target.value)}
                      >
                        {audio.serverVoices.length ? (
                          <optgroup label="TYLO One voices">
                            {audio.serverVoices.map((v) => (
                              <option key={v.uri} value={v.uri}>
                                {v.name} ({v.gender})
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                        {audio.browserSupported ? (
                          <optgroup label={audio.serverVoices.length ? "This browser's voices" : 'Voices'}>
                            <option value="">
                              {audio.activeVoice
                                ? `Automatic (${audio.activeVoice.name})`
                                : 'Automatic (best English voice)'}
                            </option>
                            {audio.voices.map((v) => {
                              const val = String(v.voiceURI || v.name);
                              return (
                                <option key={val} value={val}>
                                  {v.name} ({v.lang})
                                </option>
                              );
                            })}
                          </optgroup>
                        ) : null}
                      </select>
                      {audio.selectedVoiceURI.startsWith('zen:') ? (
                        <p className="zen-voice-menu__help">
                          Hinglish and Indian English, made on Tylo&apos;s own server. Answers are not saved.
                        </p>
                      ) : null}
                      <button
                        type="button"
                        className={`zen-voice-test-btn${audio.isTestingVoice ? ' is-active' : ''}`}
                        onClick={audio.testVoice}
                        aria-label={audio.isTestingVoice ? 'Stop voice preview' : 'Test Voice'}
                      >
                        {audio.isTestingVoice ? 'Stop preview' : 'Play a sample'}
                      </button>
                    </>
                  ) : (
                    <p className="zen-voice-menu__help">Voice playback is unavailable in this browser.</p>
                  )}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="zen-close-btn"
              onClick={closeDrawer}
              aria-label="Close Zen"
              title="Close (Esc)"
            >
              <CloseSvg />
            </button>
          </div>
        </header>

        {error ? (
          <div className="zen-error-banner" role="alert">
            <span className="zen-error-banner__text">{error}</span>
            <div className="zen-error-banner__actions">
              {lastFailedPrompt ? (
                <button
                  type="button"
                  className="zen-error-banner__btn"
                  onClick={retryLastPrompt}
                  disabled={isSending}
                >
                  Retry
                </button>
              ) : null}
              <button
                type="button"
                className="zen-error-banner__btn"
                onClick={clearError}
                aria-label="Dismiss error"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        {audio.error ? (
          <div className="zen-error-banner zen-error-banner--subtle" role="status">
            <span className="zen-error-banner__text">{audio.error}</span>
            <div className="zen-error-banner__actions">
              <button
                type="button"
                className="zen-error-banner__btn"
                onClick={audio.clearError}
                aria-label="Dismiss voice playback error"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        <ZenMessageList
          messages={messages}
          routeContext={routeContext}
          userFirstName={userFirstName}
          aiMode={aiMode}
          audio={audio}
          isOpen={isOpen}
          loadBrief={loadBrief}
          onQuickPrompt={(prompt) => void sendPrompt(prompt)}
        />

        <ZenComposer
          guest={Boolean(routeContext?.guest)}
          inputRef={inputRef}
          draft={draft}
          onDraftChange={setDraft}
          isSending={isSending}
          onSend={() => void sendPrompt()}
          onStop={() => {
            stopGenerating();
            inputRef.current?.focus();
          }}
          voice={voice}
          voiceInputAllowed={voiceInputAllowed}
        />
      </aside>
    </>
  );
}
