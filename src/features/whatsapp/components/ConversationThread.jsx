import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Bot, Check, CheckCheck, Clock, FileText, MessagesSquare, Phone, SendHorizontal } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { whatsappApi } from '../whatsappApi.js';
import {
  GROUPS, conversationTitle, formatClock, formatDay, newIdempotencyKey, problemText, senderLabel, statusMeta, templateTitle, waitedFor, windowRemaining,
} from '../whatsappUtils.js';
import { Avatar } from './ConversationList.jsx';
import MessageAttachment from './MessageAttachment.jsx';
import ReasonDialog from './ReasonDialog.jsx';
import WhatsAppText from './WhatsAppText.jsx';

const POLL_MS = 5000;
const PAGE = 100;
const STATUS_ICONS = { clock: Clock, tick: Check, ticks: CheckCheck, alert: AlertCircle };
const PROBLEMS = ['blocked', 'failed', 'ambiguous'];

function MessageBubble({ m, showSender, canRetry, onRetry }) {
  const out = m.direction === 'outbound';
  const meta = statusMeta(m.status);
  const Icon = STATUS_ICONS[meta.icon];
  const caption = m.inbound?.media ? m.inbound.media.caption : m.body;
  return (
    <li className={`wa-bubble ${out ? 'wa-bubble--out' : 'wa-bubble--in'}`}>
      {out && showSender && (
        <span className="wa-bubble__sender">
          {!m.createdBy && <Bot size={12} aria-hidden="true" />}
          {senderLabel(m)}
          {m.template && ` · ${templateTitle(m.template.name)}`}
        </span>
      )}
      <MessageAttachment message={m} />
      {m.textDeleted
        ? <p className="wa-bubble__gone">Text deleted after the retention period</p>
        : caption && <p><WhatsAppText>{caption}</WhatsAppText></p>}
      {m.buttons?.length > 0 && <span className="wa-bubble__buttons">{m.buttons.map((b) => <span key={b}>{b}</span>)}</span>}
      <span className="wa-bubble__meta">
        <time dateTime={m.createdAt}>{formatClock(m.createdAt)}</time>
        {out && Icon && <span className={`wa-status wa-status--${meta.tone}`} title={meta.label}><Icon size={14} aria-hidden="true" /><span className="wa-sr">{meta.label}</span></span>}
      </span>
      {out && PROBLEMS.includes(m.status) && (
        <span className="wa-bubble__problem">
          <strong>{meta.label}.</strong> {problemText(m)}
          {canRetry && m.canRetry && <button type="button" className="wa-link" onClick={() => onRetry(m)}>Try again</button>}
        </span>
      )}
    </li>
  );
}

/**
 * One conversation, refreshed every 5 s while the tab is visible (ADR-009). Replies are free text
 * inside the 24-hour window; outside it only an approved template can be sent.
 */
export default function ConversationThread({
  conversation, sendingOn = true, canSend, canManage, canSeePii, onBack, onUseTemplate, onChanged,
}) {
  const [messages, setMessages] = useState([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [phone, setPhone] = useState('');
  const [asking, setAsking] = useState(null);
  const keyRef = useRef(newIdempotencyKey());
  const drafts = useRef(new Map());
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const atBottom = useRef(true);
  const id = conversation?.id;
  const idRef = useRef(id);
  idRef.current = id;

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    try {
      const res = await whatsappApi.messages(id, { limit: PAGE });
      if (idRef.current !== id) return; // another conversation was opened meanwhile
      const latest = res.data || [];
      // Keep older messages already loaded above.
      setMessages((current) => {
        const seen = new Set(latest.map((m) => m.id));
        return [...current.filter((m) => !seen.has(m.id) && latest.length && m.createdAt < latest[0].createdAt), ...latest];
      });
      if (!quiet) setHasOlder(Boolean(res.meta?.hasMore));
      setError('');
    } catch (e) {
      if (!quiet && idRef.current === id) setError(e.message);
    } finally {
      if (!quiet && idRef.current === id) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setMessages([]);
    setHasOlder(false);
    setPhone('');
    setAsking(null);
    setReply(drafts.current.get(id) || '');
    atBottom.current = true;
    keyRef.current = newIdempotencyKey();
    load();
  }, [id, load]);

  // Also when a new message arrives in the conversation that is already open.
  const unread = conversation?.unreadCount || 0;
  useEffect(() => {
    if (!id || !unread || document.visibilityState !== 'visible') return;
    whatsappApi.markRead(id).then(() => onChanged?.()).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, unread]);

  useEffect(() => {
    if (!id) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [id, load]);

  // Follow new messages, unless the person has scrolled up to read older ones.
  const lastId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  // The newest message stays in view when the reply box grows or the window changes size.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => { if (atBottom.current) el.scrollTop = el.scrollHeight; });
    observer.observe(el);
    return () => observer.disconnect();
  }, [id]);

  // The box grows with the text.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, Math.round(window.innerHeight * 0.4))}px`;
    if (atBottom.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [reply, id]);

  const days = useMemo(() => {
    const groups = [];
    for (const m of messages) {
      const day = formatDay(m.createdAt);
      if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
      groups.at(-1).items.push(m);
    }
    return groups;
  }, [messages]);

  function write(text) {
    setReply(text);
    if (text) drafts.current.set(id, text);
    else drafts.current.delete(id);
  }

  async function loadOlder() {
    const el = listRef.current;
    const height = el?.scrollHeight || 0;
    setLoadingOlder(true);
    try {
      const res = await whatsappApi.messages(id, { limit: PAGE, before: messages[0]?.createdAt });
      if (idRef.current !== id) return;
      atBottom.current = false;
      setMessages((current) => [...(res.data || []), ...current]);
      setHasOlder(Boolean(res.meta?.hasMore));
      window.requestAnimationFrame(() => { if (el) el.scrollTop += el.scrollHeight - height; });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  async function sendReply(e) {
    e.preventDefault();
    const text = reply.trim();
    if (!text || sending || !conversation?.contact?.id) return;
    setSending(true);
    setError('');
    try {
      await whatsappApi.send({ to: { waContactId: conversation.contact.id }, type: 'text', purpose: 'service', text }, keyRef.current);
      keyRef.current = newIdempotencyKey();
      drafts.current.delete(id);
      if (idRef.current === id) {
        setReply('');
        atBottom.current = true;
        await load({ quiet: true });
      }
      onChanged?.();
    } catch (err) {
      if (err.status === 422 || err.status === 409) keyRef.current = newIdempotencyKey();
      setError(err.message);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  async function run(action) {
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  }
  const retry = (m, reason) => run(async () => {
    await whatsappApi.retryMessage(m.id, reason);
    await load({ quiet: true });
  });
  const askRetry = (m) => (m.status === 'ambiguous'
    ? setAsking({
      title: 'Send this message again?',
      message: 'WhatsApp did not confirm it, so they may already have it and could get it twice.',
      confirmLabel: 'Send again',
      run: (reason) => retry(m, reason),
    })
    : retry(m, 'Tried again from the conversation'));
  const askPhone = () => setAsking({
    title: 'Show the full number?',
    message: 'Your name and reason are kept in the audit log.',
    confirmLabel: 'Show number',
    run: (reason) => run(async () => setPhone((await whatsappApi.revealPhone(id, reason)).data.phone)),
  });

  if (!conversation) {
    return (
      <section className="wa-thread wa-thread--empty">
        <div className="wa-empty">
          <MessagesSquare size={36} aria-hidden="true" />
          <strong>Choose a conversation</strong>
          <p>Start with <b>Needs reply</b>: those people are waiting for someone from Tylo.</p>
        </div>
      </section>
    );
  }

  const remaining = windowRemaining(conversation.serviceWindowExpiresAt);
  const contact = conversation.contact || {};
  const title = conversationTitle(conversation);
  const fullNumber = phone || contact.phone;
  // The group beside it already says HCW.
  const showRole = conversation.knownAs?.role && !(canSend && conversation.group === 'hcw');
  const number = fullNumber ? `+${String(fullNumber).replace(/^\+/, '')}` : contact.phoneMasked;

  return (
    <section className="wa-thread" aria-label={`Conversation with ${title}`}>
      <header className="wa-thread__head">
        <button type="button" className="wa-icon-button wa-thread__back" onClick={onBack} aria-label="Back to conversations"><ArrowLeft size={20} /></button>
        <Avatar name={title} waiting={Boolean(conversation.waitingSince)} />
        <div className="wa-thread__who">
          <h2 className="wa-ellipsis">{title}</h2>
          <p>
            {showRole && <span>{conversation.knownAs.role}</span>}
            {canSend && conversation.group && (
              <label className="wa-group-pick" title="The tab this chat is in. Choose another to move it.">
                Group:
                <select
                  aria-label="Group"
                  value={conversation.group}
                  onChange={(e) => { const group = e.target.value; run(async () => { await whatsappApi.setGroup(id, group === 'auto' ? '' : group); onChanged?.(); }); }}
                >
                  {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                  {conversation.groupChosen && <option value="auto">Sort automatically</option>}
                </select>
              </label>
            )}
            {number && number !== title && <span className={fullNumber ? undefined : 'wa-masked'}>{number}</span>}
            {contact.contactId && <span>In Contact Directory</span>}
            {contact.optedOut && <span className="wa-pill wa-pill--error">Opted out of updates</span>}
          </p>
        </div>
        {conversation.waitingSince && (
          <div className="wa-waiting" role="status">
            <span>Waiting {waitedFor(conversation.waitingSince)}</span>
            {canSend && (
              <Button size="compact" variant="secondary" onClick={() => run(async () => { await whatsappApi.markAnswered(id); onChanged?.(); })}>
                <Check size={14} aria-hidden="true" /> Mark as answered
              </Button>
            )}
          </div>
        )}
        <div className="wa-thread__actions">
          {canSeePii && !fullNumber && contact.phoneMasked && !/hidden/i.test(contact.phoneMasked) && (
            <button type="button" className="wa-icon-button" onClick={askPhone} aria-label="Show number" title="Show number"><Phone size={18} aria-hidden="true" /></button>
          )}
          {fullNumber && <a className="wa-icon-button" href={`tel:${number}`} aria-label={`Call ${title}`}><Phone size={18} /></a>}
        </div>
      </header>

      <FeedbackBanner variant="error">{error}</FeedbackBanner>

      <ol
        className="wa-thread__messages"
        ref={listRef}
        aria-live="polite"
        // Keyboard users can scroll it.
        tabIndex={0}
        aria-label="Messages"
        onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}
      >
        {loading && !messages.length && <li className="wa-day">Loading…</li>}
        {hasOlder && <li className="wa-day"><Button size="compact" variant="ghost" loading={loadingOlder} loadingText="Loading…" onClick={loadOlder}>Show older messages</Button></li>}
        {days.map(({ day, items }) => (
          <Fragment key={day}>
            <li className="wa-day"><span>{day}</span></li>
            {items.map((m, i) => (
              <MessageBubble
                key={m.id}
                m={m}
                showSender={Boolean(m.template) || !(items[i - 1]?.direction === 'outbound' && senderLabel(items[i - 1]) === senderLabel(m))}
                canRetry={canManage}
                onRetry={askRetry}
              />
            ))}
          </Fragment>
        ))}
      </ol>

      {canSend && !sendingOn && <p className="wa-reply wa-reply--closed">WhatsApp sending is switched off, so you cannot reply here.</p>}
      {canSend && sendingOn && !remaining && (
        <div className="wa-reply wa-reply--closed">
          <p>They last wrote more than 24 hours ago, so WhatsApp allows only an approved template.</p>
          <Button onClick={() => onUseTemplate?.(conversation)}><FileText size={16} aria-hidden="true" /> Choose a template</Button>
        </div>
      )}
      {canSend && sendingOn && remaining && (
        <form className="wa-reply" onSubmit={sendReply}>
          <textarea
            ref={inputRef}
            rows={3}
            maxLength={4096}
            value={reply}
            onChange={(e) => write(e.target.value)}
            placeholder="Write a reply"
            aria-label="Reply"
            onKeyDown={(e) => {
              // On a phone, Enter starts a new line.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia?.('(pointer: coarse)').matches) return;
              e.preventDefault();
              sendReply(e);
            }}
          />
          <small className="wa-reply__hint">Reply freely for {remaining}. Zen pauses for 2 hours after you reply.</small>
          <Button type="submit" loading={sending} loadingText="Sending…" disabled={!reply.trim()}><SendHorizontal size={16} aria-hidden="true" /> Send</Button>
        </form>
      )}

      <ReasonDialog
        request={asking}
        onCancel={() => setAsking(null)}
        onConfirm={(reason) => { const { run: go } = asking; setAsking(null); go(reason); }}
      />
    </section>
  );
}
