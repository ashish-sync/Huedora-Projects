import { MessageSquareText } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import InternalChat from './InternalChat.jsx';
import './chatFloating.css';

/** Chat live refresh (unread badge) — every 2 minutes. */
const CHAT_UNREAD_POLL_MS = 120_000;

/**
 * Messages launcher in the app header, beside Notifications.
 * Shows a red count badge for unread chat messages and opens InternalChat as a
 * dropdown panel under the header (no navigation). Zen owns the floating corner button.
 */
export default function ChatFloatingLauncher() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const panelId = useId();
  const btnRef = useRef(null);
  const panelRef = useRef(null);

  const refreshUnread = useCallback(() => {
    api('/chat/unread-count')
      .then((response) => {
        setUnread(Number(response?.data?.count) || 0);
      })
      .catch(() => {
        /* non-blocking */
      });
  }, []);

  useEffect(() => {
    refreshUnread();
    if (import.meta.env.MODE === 'test') return undefined;
    const timer = window.setInterval(refreshUnread, CHAT_UNREAD_POLL_MS);
    return () => window.clearInterval(timer);
  }, [refreshUnread]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const hasUnread = unread > 0;
  const badgeLabel = unread > 99 ? '99+' : String(unread);

  return (
    <div className="chat-header-wrap" data-open={open ? '1' : '0'}>
      <button
        ref={btnRef}
        type="button"
        className={`header-icon-btn chat-header-btn${open ? ' is-active' : ''}${hasUnread ? ' has-unread' : ''}`}
        aria-label={hasUnread ? `Messages, ${unread} unread` : 'Messages'}
        title={hasUnread ? `${unread} unread message${unread === 1 ? '' : 's'}` : 'Messages'}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <MessageSquareText aria-hidden="true" />
        {hasUnread ? (
          <span className="header-bell-badge chat-header-btn__badge" aria-hidden="true">
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {open ? (
        <section
          ref={panelRef}
          id={panelId}
          className="chat-fab-panel chat-header-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Messages"
        >
          <div className="chat-fab-panel__body">
            <InternalChat compact onUnreadChange={(count) => setUnread(Number(count) || 0)} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
