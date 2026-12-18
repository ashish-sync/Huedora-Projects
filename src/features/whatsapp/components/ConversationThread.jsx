import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { whatsappApi } from '../whatsappApi.js';
import {
  RECIPIENT_SOURCE_LABEL,
  conversationTitle,
  formatTime,
  newIdempotencyKey,
  statusMeta,
  windowRemaining,
} from '../whatsappUtils.js';

const POLL_MS = 5000;

function MessageBubble({ m, canRetry, onRetry }) {
  const out = m.direction === 'outbound';
  const meta = statusMeta(m.status);
  return (
    <li className={`wa-bubble ${out ? 'wa-bubble--out' : 'wa-bubble--in'}`}>
      {m.template && <small className="wa-muted">Template · {m.template.name}</small>}
      <p>{m.body || (m.inbound?.media ? `[${m.type}]` : '')}</p>
      {m.inbound?.media?.caption && m.inbound.media.caption !== m.body && <p>{m.inbound.media.caption}</p>}
      <span className="wa-bubble__meta">
        <small>{formatTime(m.createdAt)}</small>
        {out && (
          <small className={`wa-status wa-status--${meta.tone}`} title={m.lastError?.message || m.blockedReason || meta.label}>
            {meta.tick} {meta.label}
          </small>
        )}
      </span>
      {out && (m.status === 'blocked' || m.status === 'failed' || m.status === 'ambiguous') && (
        <span className="wa-bubble__problem">
          {m.blockedReason || m.lastError?.message}
          {canRetry && (m.status === 'ambiguous' || m.status === 'failed') && (
            <button type="button" className="wa-link" onClick={() => onRetry(m)}>Retry</button>
          )}
        </span>
      )}
      {out && m.createdByName && <small className="wa-muted">by {m.createdByName}</small>}
    </li>
  );
}

/**
 * Conversation thread with HTTP polling (ADR-009): 5 s while the tab is visible, paused when
 * hidden. Replies are free text inside the 24-hour window; outside it the agent uses a template.
 */
export default function ConversationThread({ conversation, canSend, canManage, canSeePii, onUseTemplate, onChanged }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [phone, setPhone] = useState('');
  const keyRef = useRef(newIdempotencyKey());
  const listRef = useRef(null);
  const id = conversation?.id;

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    try {
      const res = await whatsappApi.messages(id, { limit: 100 });
      setMessages(res.data || []);
      setError('');
    } catch (e) {
      if (!quiet) setError(e.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setMessages([]);
    setPhone('');
    setReply('');
    keyRef.current = newIdempotencyKey();
    load();
    if (id && conversation?.unreadCount > 0) {
      whatsappApi.markRead(id).then(() => onChanged?.()).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!id) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [id, load]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function sendReply(e) {
    e.preventDefault();
    const text = reply.trim();
    if (!text || !conversation?.contact?.id) return;
    setSending(true);
    setError('');
    try {
      await whatsappApi.send({ to: { waContactId: conversation.contact.id }, type: 'text', purpose: 'service', text }, keyRef.current);
      keyRef.current = newIdempotencyKey();
      setReply('');
      await load({ quiet: true });
      onChanged?.();
    } catch (err) {
      if (err.status === 422 || err.status === 409) keyRef.current = newIdempotencyKey();
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function retry(m) {
    const reason = m.status === 'ambiguous'
      ? window.prompt('This message may already have been delivered. Why retry? (at least 5 characters)')
      : 'Operator retry';
    if (reason == null) return;
    try {
      await whatsappApi.retryMessage(m.id, reason);
      await load({ quiet: true });
    } catch (err) {
      setError(err.message);
    }
  }

  async function reveal() {
    const reason = window.prompt('Why do you need the full number? (recorded in the audit log)');
    if (!reason) return;
    try {
      const res = await whatsappApi.revealPhone(id, reason);
      setPhone(res.data.phone);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!conversation) {
    return <section className="wa-thread wa-thread--empty"><p className="wa-muted">Select a conversation.</p></section>;
  }

  const remaining = windowRemaining(conversation.serviceWindowExpiresAt);
  const contact = conversation.contact || {};

  return (
    <section className="wa-thread" aria-label={`Conversation with ${conversationTitle(conversation)}`}>
      <header className="wa-thread__head">
        <div>
          <h2 className="wa-thread__title">{conversationTitle(conversation)}</h2>
          <p className="wa-muted">
            {phone || contact.phone || contact.phoneMasked}
            {contact.contactId ? ` · ${RECIPIENT_SOURCE_LABEL.directory}` : ''}
            {contact.optedOut ? ' · opted out' : ''}
          </p>
        </div>
        <div className="wa-thread__actions">
          {remaining
            ? <span className="wa-pill wa-pill--ok">Reply window · {remaining} left</span>
            : <span className="wa-pill">Reply window closed</span>}
          {canSeePii && !phone && !contact.phone && (
            <Button size="compact" variant="ghost" onClick={reveal}>Show number</Button>
          )}
        </div>
      </header>

      <FeedbackBanner variant="error">{error}</FeedbackBanner>

      <ol className="wa-thread__messages" ref={listRef} aria-live="polite">
        {loading && !messages.length && <li className="wa-muted">Loading…</li>}
        {messages.map((m) => <MessageBubble key={m.id} m={m} canRetry={canManage} onRetry={retry} />)}
      </ol>

      {canSend && (
        <form className="wa-reply" onSubmit={sendReply}>
          {remaining ? (
            <>
              <textarea
                rows={2}
                maxLength={4096}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Type a reply…"
                aria-label="Reply"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendReply(e);
                  }
                }}
              />
              <Button type="submit" loading={sending} disabled={!reply.trim()}>Send</Button>
            </>
          ) : (
            <>
              <p className="wa-muted">The 24-hour reply window is closed. Only approved templates can be sent.</p>
              <Button variant="secondary" onClick={() => onUseTemplate?.(conversation)}>Send a template</Button>
            </>
          )}
        </form>
      )}
    </section>
  );
}
