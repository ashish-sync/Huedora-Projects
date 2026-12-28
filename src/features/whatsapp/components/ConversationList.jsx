import { MessageCircle, Search } from 'lucide-react';
import { GROUPS, conversationTitle, formatTime, initials, waitedFor } from '../whatsappUtils.js';
import Button from '../../../components/ui/Button.jsx';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'waiting', label: 'Needs reply' },
  { id: 'unread', label: 'Unread' },
];
const GROUP_TABS = [{ id: '', label: 'All' }, ...GROUPS];
const ROLE_OF = { hcw: 'Health Care Worker', client: 'Client', internal: 'Tylo team' };
const GROUP_EMPTY = {
  hcw: ['No HCW conversations', 'Health Care Workers appear here when their number is on a camp or in the Contact Directory.'],
  client: ['No client conversations', 'Client contacts and field persons appear here when their number is on a camp or in the client’s details.'],
  internal: ['No internal conversations', 'Colleagues appear here when their mobile number is on their user account.'],
  unknown: ['No unknown numbers', 'Every conversation has a group.'],
};
/** For everyone but Super Admins, who see only their own and their team's programs. */
const LIMITED_EMPTY = {
  '': ['No conversations in your programs', 'Clients and Health Care Workers appear here when their program is assigned to you or your team.'],
  unknown: ['No unknown numbers', 'New numbers go to a Super Admin until they are on a camp or a client’s details.'],
  internal: ['No internal conversations', 'Only colleagues you or your team wrote to appear here.'],
};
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
  group = '', onGroupChange, waitingByGroup = {}, limited = false,
}) {
  const narrowed = Boolean(group) || filter !== 'all';
  const nothing = (limited && filter === 'all' && LIMITED_EMPTY[group]) || (group && filter === 'all' && GROUP_EMPTY[group]) || EMPTY[filter];
  const [emptyTitle, emptyText] = query ? ['No match', narrowed ? 'Only the people chosen above were searched.' : 'Try another name, a word from the last message, or the full 10-digit number.'] : nothing;
  const waitingHere = group ? waitingByGroup[group] || 0 : waitingCount;
  return (
    <aside className="wa-list" aria-label="Conversations">
      <div className="wa-list__filters">
        <div className="wa-find">
          <label className="wa-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder="Search" aria-label="Search conversations" title="Search by name, client, last message or number" />
          </label>
          <select className={`wa-show${filter === 'all' ? '' : ' is-on'}`} aria-label="Show" value={filter} onChange={(e) => onFilterChange(e.target.value)}>
            {FILTERS.map((f) => <option key={f.id} value={f.id}>{f.id === 'waiting' && waitingHere > 0 ? `${f.label} (${waitingHere})` : f.label}</option>)}
          </select>
        </div>
        <div className="wa-groups" role="group" aria-label="Who">
          {GROUP_TABS.map((g) => (
            <button key={g.id} type="button" className={group === g.id ? 'is-active' : ''} aria-pressed={group === g.id} aria-label={waitingByGroup[g.id] > 0 ? `${g.label}, ${waitingByGroup[g.id]} need a reply` : g.label} onClick={() => onGroupChange?.(g.id)}>
              {g.label}
              {waitingByGroup[g.id] > 0 && <span className="wa-groups__n">{waitingByGroup[g.id]}</span>}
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
          {query && narrowed && <Button size="compact" variant="secondary" onClick={() => { onGroupChange?.(''); onFilterChange?.('all'); }}>Search everyone</Button>}
        </div>
      )}

      <ul className="wa-list__items">
        {conversations.map((c) => {
          const title = conversationTitle(c);
          const role = c.knownAs?.role || ROLE_OF[c.group];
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
                  <span className="wa-row__line">
                    <span className="wa-ellipsis wa-row__preview">
                      {c.lastDirection === 'outbound' && <b>{SENT_BY[c.lastSentBy] || 'Sent: '}</b>}
                      {(c.lastMessagePreview || 'No text').replace(/[*_~]/g, '')}
                    </span>
                    {c.unreadCount > 0 && <span className="wa-count" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}
                  </span>
                  {(role || c.waitingSince || c.contact?.optedOut) && (
                    <span className="wa-row__line">
                      <span className="wa-ellipsis wa-row__role">{role}{c.contact?.optedOut && <span className="wa-row__stopped">{role ? ', opted out' : 'Opted out'}</span>}</span>
                      {c.waitingSince && <span className="wa-row__waiting">Waiting {waitedFor(c.waitingSince)}</span>}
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
