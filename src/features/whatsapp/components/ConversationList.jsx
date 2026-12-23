import { MessageCircle, Search } from 'lucide-react';
import { conversationTitle, formatTime, initials, waitedFor } from '../whatsappUtils.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'waiting', label: 'Needs reply' },
  { id: 'unread', label: 'Unread' },
];
const SENT_BY = { team: 'Tylo: ', zen: 'Zen: ', auto: 'Auto: ' };
const EMPTY = {
  all: ['No conversations yet', 'Messages people send to the Tylo Care number appear here.'],
  waiting: ['Nobody is waiting', 'Everyone who needed a person has been answered.'],
  unread: ['Nothing unread', 'You have seen every message.'],
};

export function Avatar({ name, waiting = false }) {
  return <span className={`wa-avatar${waiting ? ' is-waiting' : ''}`} aria-hidden="true">{initials(name)}</span>;
}

export default function ConversationList({
  conversations = [], total = 0, activeId, onSelect, loading, query, onQueryChange, filter = 'all', onFilterChange, waitingCount = 0,
}) {
  const [emptyTitle, emptyText] = query ? ['No match', 'Try a name, or the full 10-digit number.'] : EMPTY[filter];
  return (
    <aside className="wa-list" aria-label="Conversations">
      <div className="wa-list__filters">
        <label className="wa-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder="Search name, client or full number" aria-label="Search conversations" />
        </label>
        <div className="wa-chips" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={filter === f.id ? 'is-active' : ''} aria-pressed={filter === f.id} onClick={() => onFilterChange(f.id)}>
              {f.label}
              {f.id === 'waiting' && waitingCount > 0 && <span className="wa-count">{waitingCount}</span>}
            </button>
          ))}
        </div>
      </div>

      {loading && !conversations.length && (
        <div className="wa-list__loading" role="status" aria-label="Loading conversations">{[1, 2, 3, 4].map((n) => <span key={n} />)}</div>
      )}
      {!loading && !conversations.length && (
        <div className="wa-empty">
          <MessageCircle size={28} aria-hidden="true" />
          <strong>{emptyTitle}</strong>
          <p>{emptyText}</p>
        </div>
      )}

      <ul className="wa-list__items">
        {conversations.map((c) => {
          const title = conversationTitle(c);
          return (
            <li key={c.id}>
              <button
                type="button"
                className={`wa-row${c.id === activeId ? ' is-active' : ''}${c.unreadCount > 0 ? ' is-unread' : ''}`}
                onClick={() => onSelect(c)}
                aria-current={c.id === activeId ? 'true' : undefined}
              >
                <Avatar name={title} waiting={Boolean(c.waitingSince)} />
                <span className="wa-row__main">
                  <span className="wa-row__line">
                    <strong className="wa-ellipsis">{title}</strong>
                    <time dateTime={c.lastMessageAt || undefined}>{formatTime(c.lastMessageAt)}</time>
                  </span>
                  {c.knownAs?.role && <span className="wa-ellipsis wa-row__role">{c.knownAs.role}</span>}
                  <span className="wa-row__line">
                    <span className="wa-ellipsis wa-row__preview">
                      {c.lastDirection === 'outbound' && <b>{SENT_BY[c.lastSentBy] || 'Sent: '}</b>}
                      {(c.lastMessagePreview || 'No text').replace(/[*_~]/g, '')}
                    </span>
                    {c.unreadCount > 0 && <span className="wa-count" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}
                  </span>
                  {(c.waitingSince || c.contact?.optedOut) && (
                    <span className="wa-row__tags">
                      {c.waitingSince && <span className="wa-pill wa-pill--warn">Needs reply · {waitedFor(c.waitingSince)}</span>}
                      {c.contact?.optedOut && <span className="wa-pill wa-pill--error">Opted out</span>}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {total > conversations.length && conversations.length > 0 && (
        <p className="wa-list__more">Showing the latest {conversations.length} of {total}. Search to find older ones.</p>
      )}
    </aside>
  );
}
