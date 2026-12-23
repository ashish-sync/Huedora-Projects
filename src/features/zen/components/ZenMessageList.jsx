import { memo, useEffect, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, Square } from 'lucide-react';
import { AUDIO_STATES, ZEN_ROLES } from '../types/zenTypes.js';
import ZenIcon from './ZenIcon.jsx';
import ZenDataCard from './ZenDataCard.jsx';
import ZenCampBrief, { hasCampBrief } from './ZenCampBrief.jsx';

/**
 * Starter questions per module: how-to questions, plus a live read-only lookup where one fits.
 * The last one is answered locally (no AI request).
 */
const MODULE_PROMPTS = {
  Home: ['What’s waiting for me?', 'How are our camps doing this month?'],
  'Camp One': ['How are our camps doing this month?', 'Which camps are unassigned this month?'],
  'Sab Theek': ['Which HCWs have not reached yet?', 'Which camps have weather risk?'],
  'Finance One': ['Which client invoices are overdue?', 'How many camp payouts are pending?'],
  'Asset One': ['How many devices are under repair?', 'How do I run an asset audit?'],
  'Movement One': ['How many goods issues are still open?', 'How do I record a goods receipt?'],
  'Logistics One': ['How do I track a shipment?', 'How do I create a dispatch?'],
  'Request One': ['Which requests are pending approval?', 'How do I raise a repair request?'],
  'Master One': ['How do I add a client contact?', 'How does KYC review work?'],
  'Document One': ['Which agreements expire soon?', 'How do I send an agreement?'],
  'Verification One': ['Which devices are in Danger?', 'How many verifications are pending?'],
  'Tracking Dashboard': ['Compare camps this month and last month', 'Give me this month’s operations summary'],
  Notifications: ['What’s waiting for me?', 'How do I act on an approval?'],
  'Roles & Permissions': ['How do I give someone access to a module?', 'What does each role allow?'],
  // Outside pages (no keyboard tips). Client One also answers about the client's own camps
  'Camp Request Form': ['How do I fill this form?', 'Why must the camp be booked in advance?', 'The address is not listed. What do I do?'],
  'Activity Form': ['What do I need to submit?', 'My camera or location is not working', 'How do I upload the Doctor Form?'],
  'Client One Portal': ['How are our camps doing this month?', 'Show my camps tomorrow', 'How do I export my camps?'],
};
const GUEST_MODULES = new Set(['Camp Request Form', 'Activity Form', 'Client One Portal']);
const DEFAULT_PROMPTS = ['What can I do here?', 'What’s waiting for me?'];
const HELP_PROMPT = 'Explain keyboard & voice controls';

/** "Good morning" / "Good afternoon" / "Good evening" by the user's local time. */
export function timeGreeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function starterPromptsFor(module) {
  if (GUEST_MODULES.has(module)) return MODULE_PROMPTS[module];
  return [...(MODULE_PROMPTS[module] || DEFAULT_PROMPTS), HELP_PROMPT];
}

function ArrowSvg() {
  return <ArrowRight size={14} aria-hidden="true" />;
}

function PlaySvg() {
  return <Play size={13} fill="currentColor" aria-hidden="true" />;
}

function PauseSvg() {
  return <Pause size={13} fill="currentColor" aria-hidden="true" />;
}

function StopSvg() {
  return <Square size={13} fill="currentColor" aria-hidden="true" />;
}

function AssistantAudioControls({ messageId, text, audio }) {
  if (!text) return null;

  if (!audio?.isSupported) {
    return (
      <div className="zen-msg__audio">
        <span className="zen-msg__audio-fallback">Audio unavailable</span>
      </div>
    );
  }

  const isActive = audio.activeMessageId === messageId;
  const isPlaying = isActive && audio.status === AUDIO_STATES.PLAYING;
  const isPaused = isActive && audio.status === AUDIO_STATES.PAUSED;

  return (
    <div className="zen-msg__audio" role="group" aria-label="Response audio controls">
      {!isPlaying && !isPaused ? (
        <button
          type="button"
          className="zen-audio-btn"
          onClick={() => audio.speak(messageId, text)}
          aria-label="Play response"
          title="Play"
        >
          <PlaySvg />
          <span>Play</span>
        </button>
      ) : null}

      {isPlaying ? (
        <button
          type="button"
          className="zen-audio-btn is-active"
          onClick={audio.pause}
          aria-label="Pause audio"
          title="Pause"
        >
          <PauseSvg />
          <span>Pause</span>
        </button>
      ) : null}

      {isPaused ? (
        <button
          type="button"
          className="zen-audio-btn is-active"
          onClick={audio.resume}
          aria-label="Resume audio"
          title="Resume"
        >
          <PlaySvg />
          <span>Resume</span>
        </button>
      ) : null}

      {isPlaying || isPaused ? (
        <button
          type="button"
          className="zen-audio-btn"
          onClick={audio.stop}
          aria-label="Stop audio"
          title="Stop"
        >
          <StopSvg />
          <span>Stop</span>
        </button>
      ) : null}
    </div>
  );
}

export default function ZenMessageList({
  messages,
  routeContext,
  userFirstName = '',
  aiMode = 'unknown',
  audio,
  isOpen = false,
  loadBrief,
  onQuickPrompt,
}) {
  const bottomRef = useRef(null);
  const listRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const prevCountRef = useRef(messages.length);

  // Follow new content only while the reader is at (or near) the bottom, so scrolling
  // up to re-read an earlier answer isn't interrupted. A new message always scrolls.
  useEffect(() => {
    const grew = messages.length > prevCountRef.current;
    prevCountRef.current = messages.length;
    if (grew || stickToBottomRef.current) {
      stickToBottomRef.current = true;
      bottomRef.current?.scrollIntoView?.({ block: 'end' });
    }
  }, [messages]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  if (!messages.length) {
    const moduleName = routeContext?.module || 'TYLO One';
    const showBrief = Boolean(loadBrief) && hasCampBrief(routeContext?.module);
    return (
      <div className="zen-messages zen-messages--empty">
        <div className={`zen-welcome${showBrief ? ' zen-welcome--brief' : ''}`}>
          <div className="zen-welcome__avatar" aria-hidden="true">
            <ZenIcon size={34} />
          </div>
          <h3 className="zen-welcome__title">
            {timeGreeting()}
            {userFirstName ? `, ${userFirstName}` : ''}
          </h3>
          <p className="zen-welcome__desc">
            {routeContext?.guest && showBrief
              ? <>I’m Zen. Ask me about your camps, or how to use <strong>Client One</strong>.</>
              : routeContext?.guest
              ? <>I’m Zen. Ask me how to use the <strong>{moduleName}</strong>.</>
              : <>I’m Zen, your guide to TYLO One. What would you like to do in <strong>{moduleName}</strong>?</>}
          </p>

          {showBrief ? <ZenCampBrief isOpen={isOpen} loadBrief={loadBrief} onAsk={onQuickPrompt} /> : null}

          <div className="zen-suggestions" role="group" aria-label="Suggested questions">
            <p className="zen-suggestions__label">You could ask me</p>
            {starterPromptsFor(routeContext?.module).map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="zen-suggestion-chip"
                onClick={() => onQuickPrompt?.(prompt)}
              >
                <span>{prompt}</span>
                <ArrowSvg />
              </button>
            ))}
          </div>
          {aiMode !== 'live' && !routeContext?.guest ? (
            <p className="zen-welcome__note">I’m in preview, so for now I share built-in guidance for each module.</p>
          ) : null}
        </div>
      </div>
    );
  }

  // While a reply streams, aria-busy holds announcements so screen readers read the
  // finished answer once instead of every partial chunk.
  const isStreaming = messages.some((m) => m.streaming);

  return (
    <div
      ref={listRef}
      onScroll={handleScroll}
      className="zen-messages"
      role="log"
      aria-live="polite"
      aria-busy={isStreaming}
      aria-label="Zen conversation"
    >
      {messages.map((msg) => (
        <ZenMessageItem
          key={msg.id}
          msg={msg}
          // User bubbles never need audio, so they skip re-rendering on audio changes
          audio={msg.role === ZEN_ROLES.USER ? null : audio}
        />
      ))}
      <div ref={bottomRef} aria-hidden="true" />
    </div>
  );
}

/** Memoized bubble: while a reply streams, only that bubble re-renders. */
const ZenMessageItem = memo(function ZenMessageItem({ msg, audio }) {
  const isUser = msg.role === ZEN_ROLES.USER;
  return (
    <article
      className={`zen-msg ${isUser ? 'zen-msg--user' : 'zen-msg--assistant'}`}
      aria-busy={msg.streaming ? true : undefined}
    >
      <div className="zen-msg__bubble">
        {msg.streaming && !msg.text ? (
          <ZenPending />
        ) : (
          <p className="zen-msg__text">{msg.text}</p>
        )}
        {!isUser ? (msg.cards || []).map((card, i) => <ZenDataCard key={i} card={card} />) : null}
        {msg.stopped ? <span className="zen-msg__stopped">Stopped</span> : null}
      </div>

      {!isUser && !msg.streaming && msg.text ? (
        <AssistantAudioControls messageId={msg.id} text={msg.text} audio={audio} />
      ) : null}
    </article>
  );
});

/**
 * Honest wait states, shown only until the first word arrives: just thinking, then a plain
 * note if it's slow.
 * The thresholds sit below the server's 15 s first-word limit, after which Retry appears.
 */
export const ZEN_PENDING_STAGES = [
  { afterMs: 0, text: 'Thinking about your question…' },
  { afterMs: 5000, text: 'Still waiting for a reply…' },
  { afterMs: 10000, text: 'This is taking longer than usual. You can stop and ask again.' },
];

export function ZenPending() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const timers = ZEN_PENDING_STAGES.slice(1).map((s, i) =>
      window.setTimeout(() => setStage(i + 1), s.afterMs),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <span className="zen-typing">
      <span className="zen-typing__label">{ZEN_PENDING_STAGES[stage].text}</span>
      <span className="zen-typing__dot" aria-hidden="true" />
      <span className="zen-typing__dot" aria-hidden="true" />
      <span className="zen-typing__dot" aria-hidden="true" />
    </span>
  );
}
