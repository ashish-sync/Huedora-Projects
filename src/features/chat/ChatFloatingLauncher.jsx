import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import Button from '../../components/ui/Button.jsx';
import InternalChat from './InternalChat.jsx';
import { CHAT_FAB_BLUE, CHAT_FAB_RED } from './chatFabAssets.js';
import './chatFloating.css';

const CHAT_UNREAD_POLL_MS = 15_000;

/**
 * Persistent bottom-right Messages launcher for the authenticated app shell.
 * Blue when all caught up; red (+ badge) when unread chat messages exist.
 * Opens InternalChat as an on-page floating panel (no navigation).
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

  const closePanel = () => {
    setOpen(false);
    btnRef.current?.focus();
  };

  const hasUnread = unread > 0;
  const iconSrc = hasUnread ? CHAT_FAB_RED : CHAT_FAB_BLUE;
  const badgeLabel = unread > 99 ? '99+' : String(unread);
  const subtitle = hasUnread
    ? `${unread} unread`
    : 'Internal chat';

  return (
    <div className="chat-fab-root" data-open={open ? '1' : '0'}>
      {open ? (
        <section
          ref={panelRef}
          id={panelId}
          className="chat-fab-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Messages"
        >
          <header className="chat-fab-panel__head">
            <div className="chat-fab-panel__identity">
              <h2 className="chat-fab-panel__title">Messages</h2>
              <p className="chat-fab-panel__subtitle">{subtitle}</p>
            </div>
            <Button
              variant="ghost"
              size="compact"
              type="button"
              className="chat-fab-panel__close"
              aria-label="Close messages"
              title="Close"
              onClick={closePanel}
            >
              ×
            </Button>
          </header>
          <div className="chat-fab-panel__body">
            <InternalChat
              compact
              onUnreadChange={(count) => setUnread(Number(count) || 0)}
            />
          </div>
        </section>
      ) : null}

      <button
        ref={btnRef}
        type="button"
        className={'chat-fab-btn' + (open ? ' is-open' : '')}
        aria-label={hasUnread ? `Messages, ${unread} unread` : 'Messages'}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <img
          className="chat-fab-btn__img"
          src={iconSrc}
          alt=""
          width={56}
          height={56}
          draggable={false}
        />
        {hasUnread && !open ? (
          <span className="chat-fab-btn__badge" aria-hidden="true">
            {badgeLabel}
          </span>
        ) : null}
      </button>
    </div>
  );
}
