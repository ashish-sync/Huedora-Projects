import { useEffect, useId, useRef, useState } from 'react';
import { Check, CheckCheck, Ellipsis } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatTime } from '../../shared/dateFormat.js';
import { openUploadView } from '../../shared/uploadViewUrl.js';
import { CHAT_REACTIONS } from './chatApi.js';

function ReadTicks({ message, selfId, peerId }) {
  if (String(message.senderId) !== String(selfId)) return null;
  const readBy = Array.isArray(message.readBy) ? message.readBy.map(String) : [];
  const peerRead = peerId && readBy.includes(String(peerId));
  return (
    <span
      className={'tylo-chat-ticks' + (peerRead ? ' is-read' : '')}
      aria-label={peerRead ? 'Read' : 'Sent'}
      title={peerRead ? 'Read' : 'Sent'}
    >
      {peerRead ? <CheckCheck size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
    </span>
  );
}

export default function ChatBubble({
  message,
  mine,
  selfId,
  peerId,
  showDay,
  dayLabel,
  onReply,
  onReact,
  onEdit,
  onPin,
  onDelete,
  isPinned,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuId = useId();
  const deleted = message.isDeleted === true;

  useEffect(() => {
    if (!menuOpen && !reactOpen) return undefined;
    const onDoc = (event) => {
      if (btnRef.current?.contains(event.target)) return;
      const menu = document.getElementById(menuId);
      if (menu?.contains(event.target)) return;
      setMenuOpen(false);
      setReactOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setReactOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen, reactOpen, menuId]);

  const openMenu = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPos({
        top: Math.min(window.innerHeight - 220, rect.bottom + 4),
        left: Math.min(window.innerWidth - 180, Math.max(8, rect.right - 160)),
      });
    }
    setReactOpen(false);
    setMenuOpen((v) => !v);
  };

  const reactions = Array.isArray(message.reactions) ? message.reactions : [];
  const attachments = Array.isArray(message.attachments) ? message.attachments : [];

  return (
    <div>
      {showDay ? <div className="tylo-chat-day-chip">{dayLabel}</div> : null}
      <div className={'tylo-chat-bubble-row' + (mine ? ' is-mine' : '')}>
        <div className={'tylo-chat-bubble-wrap' + (mine ? ' is-mine' : '')}>
          {!deleted ? (
            <button
              ref={btnRef}
              type="button"
              className="tylo-chat-bubble-menu-btn"
              aria-label="Message actions"
              aria-expanded={menuOpen}
              onClick={openMenu}
            >
              <Ellipsis size={16} aria-hidden="true" />
            </button>
          ) : null}

          <div className={'tylo-chat-bubble' + (mine ? ' is-mine' : '') + (deleted ? ' is-deleted' : '')}>
            {message.replyPreview ? (
              <div className="tylo-chat-reply-quote">
                <span>{message.replyPreview.body || 'Message'}</span>
              </div>
            ) : null}

            {attachments.length ? (
              <ul className="tylo-chat-attachments">
                {attachments.map((file) => (
                  <li key={file.fileId || file.urlKey || file.fileName}>
                    <button
                      type="button"
                      className="tylo-chat-attachment-link"
                      onClick={() => openUploadView(file.url || file.urlKey)}
                    >
                      {file.fileName || 'Attachment'}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {message.body ? <p>{message.body}</p> : null}

            <div className="tylo-chat-bubble-meta">
              {message.editedAt && !deleted ? <span className="tylo-chat-edited">Edited</span> : null}
              {isPinned ? <span className="tylo-chat-pinned-tag">Pinned</span> : null}
              <time>{formatTime(message.createdAt)}</time>
              <ReadTicks message={message} selfId={selfId} peerId={peerId} />
            </div>
          </div>

          {reactions.length ? (
            <div className="tylo-chat-reaction-row">
              {reactions.map((row) => {
                const mineReact = (row.userIds || []).map(String).includes(String(selfId));
                return (
                  <button
                    key={row.emoji}
                    type="button"
                    className={'tylo-chat-reaction-chip' + (mineReact ? ' is-mine' : '')}
                    onClick={() => onReact?.(message, row.emoji, mineReact)}
                    aria-label={`${row.emoji} ${row.userIds?.length || 0}`}
                  >
                    <span>{row.emoji}</span>
                    <span>{row.userIds?.length || 0}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {menuOpen
        ? createPortal(
          <div
            id={menuId}
            className="tylo-chat-action-menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            role="menu"
          >
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onReply?.(message); }}>
              Reply
            </button>
            <button type="button" role="menuitem" onClick={() => { setReactOpen(true); setMenuOpen(false); }}>
              React
            </button>
            {mine ? (
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onEdit?.(message); }}>
                Edit
              </button>
            ) : null}
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onPin?.(message, isPinned); }}>
              {isPinned ? 'Unpin' : 'Pin'}
            </button>
            {mine ? (
              <button
                type="button"
                role="menuitem"
                className="is-danger"
                onClick={() => { setMenuOpen(false); onDelete?.(message); }}
              >
                Delete
              </button>
            ) : null}
          </div>,
          document.body,
        )
        : null}

      {reactOpen
        ? createPortal(
          <div
            id={`${menuId}-react`}
            className="tylo-chat-action-menu tylo-chat-react-menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            role="menu"
          >
            {CHAT_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitem"
                className="tylo-chat-react-pick"
                onClick={() => {
                  setReactOpen(false);
                  onReact?.(message, emoji, false);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}
