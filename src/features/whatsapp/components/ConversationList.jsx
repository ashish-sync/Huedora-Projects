import { conversationTitle, formatTime } from '../whatsappUtils.js';

export default function ConversationList({ conversations = [], activeId, onSelect, loading, query, onQueryChange, unreadOnly, onUnreadOnlyChange }) {
  return (
    <aside className="wa-list" aria-label="Conversations">
      <div className="wa-list__filters">
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search name or full number"
          aria-label="Search conversations"
        />
        <label className="wa-check">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => onUnreadOnlyChange(e.target.checked)} />
          Unread only
        </label>
      </div>
      {loading && !conversations.length && <p className="wa-muted wa-pad">Loading conversations…</p>}
      {!loading && !conversations.length && (
        <p className="wa-muted wa-pad">No conversations yet. Start one with “New message”.</p>
      )}
      <ul className="wa-list__items">
        {conversations.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`wa-list__item${c.id === activeId ? ' is-active' : ''}`}
              onClick={() => onSelect(c)}
              aria-current={c.id === activeId ? 'true' : undefined}
            >
              <span className="wa-avatar" aria-hidden="true">{conversationTitle(c).slice(0, 1).toUpperCase()}</span>
              <span className="wa-list__main">
                <span className="wa-list__row">
                  <strong className="wa-ellipsis">{conversationTitle(c)}</strong>
                  <small className="wa-muted">{formatTime(c.lastMessageAt)}</small>
                </span>
                <span className="wa-list__row">
                  <span className="wa-ellipsis wa-muted">
                    {c.lastDirection === 'outbound' ? 'You: ' : ''}
                    {c.lastMessagePreview || '—'}
                  </span>
                  {c.unreadCount > 0 && <span className="wa-badge" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}
                </span>
                {c.contact?.optedOut && <span className="wa-pill wa-pill--error wa-pill--xs">Opted out</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
