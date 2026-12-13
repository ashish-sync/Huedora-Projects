import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DeleteConfirmDialog from '../../components/ui/DeleteConfirmDialog.jsx';
import { useAuth } from '../../shared/auth.jsx';
import { formatDate } from '../../shared/dateFormat.js';
import { chatApi } from './chatApi.js';
import ChatBubble from './ChatBubble.jsx';
import { isChatThreadNearBottom } from './chatThreadScroll.js';
import './internalChat.css';

/** Chat live refresh (open thread + conversation list) — every 2 minutes. */
const CHAT_POLL_MS = 120_000;

function firstName(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts[0] || 'Colleague';
}

function personInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatDayLabel(value) {
  if (!value) return '';
  try {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const sameDay = (a, b) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(date, today)) return 'Today';
    if (sameDay(date, yesterday)) return 'Yesterday';
    return formatDate(date);
  } catch {
    return '';
  }
}

function extractMentionIds(text, directory, peer) {
  const ids = new Set();
  const people = [...(directory || [])];
  if (peer?.id) people.push(peer);
  const lower = String(text || '');
  for (const person of people) {
    const name = firstName(person.fullName);
    if (!name) continue;
    const token = `@${name}`;
    if (lower.toLowerCase().includes(token.toLowerCase())) {
      ids.add(String(person.id));
    }
  }
  return [...ids];
}

export default function InternalChat({ compact = false, onUnreadChange }) {
  const { user } = useAuth();
  const selfId = String(user?._id || user?.id || '');
  const [directory, setDirectory] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState([]);
  const [pinnedMessage, setPinnedMessage] = useState(null);
  const [typingUserIds, setTypingUserIds] = useState([]);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const threadEndRef = useRef(null);
  const threadBodyRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const activeIdRef = useRef('');
  const composerRef = useRef(null);
  const searchInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const pollRef = useRef(null);
  const typingTimerRef = useRef(null);

  const activeConversation = useMemo(
    () => conversations.find((row) => row.id === activeId) || null,
    [conversations, activeId],
  );

  const searchQuery = search.trim().toLowerCase();

  function focusPeopleSearch() {
    setMobileShowThread(false);
    searchInputRef.current?.focus();
  }

  const filteredDirectory = useMemo(() => {
    const openPeerIds = new Set(
      conversations.map((row) => row.peer?.id).filter(Boolean),
    );
    return directory
      .filter((person) => !openPeerIds.has(person.id))
      .filter((person) => {
        if (!searchQuery) return true;
        return `${person.fullName} ${person.designation} ${person.email}`.toLowerCase().includes(searchQuery);
      });
  }, [directory, conversations, searchQuery]);

  const filteredConversations = useMemo(() => {
    if (!searchQuery) return conversations;
    return conversations.filter((row) => {
      const hay = `${row.peer?.fullName || ''} ${row.lastMessagePreview || ''}`.toLowerCase();
      return hay.includes(searchQuery);
    });
  }, [conversations, searchQuery]);

  const unreadTotal = useMemo(
    () => conversations.reduce((sum, row) => sum + (Number(row.unreadCount) || 0), 0),
    [conversations],
  );

  const mentionCandidates = useMemo(() => {
    if (!mentionOpen || !activeConversation?.peer) return [];
    const peer = activeConversation.peer;
    const q = draft.split('@').pop()?.toLowerCase() || '';
    const name = firstName(peer.fullName).toLowerCase();
    if (q && !name.startsWith(q) && !String(peer.fullName || '').toLowerCase().includes(q)) {
      return [];
    }
    return [peer];
  }, [mentionOpen, activeConversation, draft]);

  useEffect(() => {
    onUnreadChange?.(unreadTotal);
  }, [unreadTotal, onUnreadChange]);

  const refreshLists = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setError('');
    try {
      const [dirRes, convRes] = await Promise.all([
        chatApi.directory(),
        chatApi.conversations(),
      ]);
      setDirectory(Array.isArray(dirRes?.data) ? dirRes.data : []);
      setConversations(Array.isArray(convRes?.data) ? convRes.data : []);
    } catch (err) {
      if (!silent) setError(err?.message || 'Unable to load messages');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const loadThread = useCallback(async (conversationId, { silent = false } = {}) => {
    if (!conversationId) return;
    if (!silent) setLoadingThread(true);
    try {
      const res = await chatApi.messages(conversationId, { page: 1, limit: 80 });
      setMessages(Array.isArray(res?.data) ? res.data : []);
      setPinnedMessage(res?.pinnedMessage || null);
      setTypingUserIds(Array.isArray(res?.typingUserIds) ? res.typingUserIds : []);
      await chatApi.read(conversationId);
      setConversations((prev) =>
        prev.map((row) => (row.id === conversationId ? { ...row, unreadCount: 0 } : row)),
      );
    } catch (err) {
      if (!silent) setError(err?.message || 'Unable to load conversation');
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    refreshLists();
  }, [refreshLists]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      setPinnedMessage(null);
      setTypingUserIds([]);
      return undefined;
    }
    loadThread(activeId);
    if (import.meta.env.MODE === 'test') return undefined;
    pollRef.current = window.setInterval(() => {
      loadThread(activeId, { silent: true });
      refreshLists({ silent: true });
    }, CHAT_POLL_MS);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [activeId, loadThread, refreshLists]);

  const scrollThreadToEnd = useCallback((behavior = 'smooth') => {
    const body = threadBodyRef.current;
    if (body && typeof body.scrollTo === 'function') {
      body.scrollTo({ top: body.scrollHeight, behavior });
      return;
    }
    threadEndRef.current?.scrollIntoView?.({ behavior, block: 'end' });
  }, []);

  const handleThreadScroll = () => {
    stickToBottomRef.current = isChatThreadNearBottom(threadBodyRef.current);
  };

  useEffect(() => {
    const switchedConversation = activeIdRef.current !== activeId;
    activeIdRef.current = activeId;
    if (switchedConversation) {
      stickToBottomRef.current = true;
      requestAnimationFrame(() => scrollThreadToEnd('auto'));
      return;
    }
    // Polling / reactions refresh `messages` often — only follow when the user is already at the bottom.
    if (!stickToBottomRef.current) return;
    scrollThreadToEnd('smooth');
  }, [messages, activeId, scrollThreadToEnd]);

  useEffect(() => {
    if (compact) return;
    const el = composerRef.current;
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    const raw = el.scrollHeight;
    const next = Math.min(Math.max(raw, 32), 72);
    el.style.height = `${next}px`;
    el.style.overflowY = raw > 72 ? 'auto' : 'hidden';
  }, [draft, compact]);

  const bumpTyping = useCallback(() => {
    if (!activeId || import.meta.env.MODE === 'test') return;
    if (typingTimerRef.current) return;
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = null;
    }, 2000);
    chatApi.typing(activeId).catch(() => {});
  }, [activeId]);

  const openConversation = async (conversation) => {
    setActiveId(conversation.id);
    setMobileShowThread(true);
    setReplyTo(null);
    setEditTarget(null);
    setPendingFiles([]);
    requestAnimationFrame(() => {
      composerRef.current?.focus?.({ preventScroll: true });
    });
  };

  const startChatWith = async (person) => {
    setError('');
    try {
      const res = await chatApi.startDm(person.id);
      const conversation = res?.data;
      if (!conversation?.id) throw new Error('Could not start chat');
      setConversations((prev) => {
        const others = prev.filter((row) => row.id !== conversation.id);
        return [conversation, ...others];
      });
      setActiveId(conversation.id);
      setMobileShowThread(true);
      setSearch('');
      requestAnimationFrame(() => {
        composerRef.current?.focus?.({ preventScroll: true });
      });
    } catch (err) {
      setError(err?.message || 'Unable to start chat');
    }
  };

  const upsertMessage = (message) => {
    if (!message?.id) return;
    setMessages((prev) => {
      const idx = prev.findIndex((row) => row.id === message.id);
      if (idx === -1) return [...prev, message];
      const next = prev.slice();
      next[idx] = message;
      return next;
    });
  };

  const focusComposer = useCallback(() => {
    const el = composerRef.current;
    if (!el || typeof el.focus !== 'function') return;
    // Send button / disabled state can steal focus; restore after paint.
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
    });
  }, []);

  const handleSend = async (event) => {
    event?.preventDefault?.();
    const text = draft.trim();
    const filesToSend = pendingFiles;
    const replySnapshot = replyTo;
    const editing = editTarget;
    if ((!text && !filesToSend.length && !editing) || !activeId || sending) return;
    setSending(true);
    setError('');
    // Clear immediately so the same thread stays ready for the next message.
    setDraft('');
    setReplyTo(null);
    setEditTarget(null);
    setPendingFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    stickToBottomRef.current = true;
    focusComposer();
    try {
      if (editing) {
        const res = await chatApi.edit(activeId, editing.id, text);
        upsertMessage(res?.data);
        return;
      }

      let attachments = [];
      if (filesToSend.length) {
        const uploaded = await chatApi.upload(activeId, filesToSend);
        attachments = Array.isArray(uploaded?.data) ? uploaded.data : [];
      }
      const mentionUserIds = extractMentionIds(text, directory, activeConversation?.peer);
      const res = await chatApi.send(activeId, {
        body: text,
        replyToMessageId: replySnapshot?.id || undefined,
        mentionUserIds,
        attachments,
      });
      const message = res?.data;
      if (message) {
        upsertMessage(message);
        setConversations((prev) => {
          const next = prev.map((row) =>
            row.id === activeId
              ? {
                  ...row,
                  lastMessageAt: message.createdAt,
                  lastMessagePreview: message.body || row.lastMessagePreview,
                  lastSenderId: message.senderId,
                  unreadCount: 0,
                }
              : row,
          );
          next.sort((a, b) => String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || '')));
          return next;
        });
      }
    } catch (err) {
      setError(err?.message || 'Unable to send message');
      // Restore only if the user has not already started the next message.
      setDraft((current) => (current ? current : text));
      if (replySnapshot) setReplyTo(replySnapshot);
      if (editing) setEditTarget(editing);
      if (filesToSend.length) setPendingFiles(filesToSend);
    } finally {
      setSending(false);
      focusComposer();
    }
  };

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend(event);
    }
  };

  const handleDraftChange = (value) => {
    setDraft(value);
    setMentionOpen(/(^|\s)@[^\s]*$/.test(value));
    bumpTyping();
  };

  const insertMention = (person) => {
    const name = firstName(person.fullName);
    const next = draft.replace(/(^|\s)@[^\s]*$/, `$1@${name} `);
    setDraft(next);
    setMentionOpen(false);
    composerRef.current?.focus?.();
  };

  const onReact = async (message, emoji, alreadyMine) => {
    try {
      const res = alreadyMine
        ? await chatApi.unreact(activeId, message.id, emoji)
        : await chatApi.react(activeId, message.id, emoji);
      upsertMessage(res?.data);
    } catch (err) {
      setError(err?.message || 'Unable to update reaction');
    }
  };

  const onPin = async (message, isPinned) => {
    try {
      const res = isPinned
        ? await chatApi.unpin(activeId, message.id)
        : await chatApi.pin(activeId, message.id);
      upsertMessage(res?.data);
      setPinnedMessage(isPinned ? null : res?.data || message);
      await loadThread(activeId, { silent: true });
    } catch (err) {
      setError(err?.message || 'Unable to update pin');
    }
  };

  const confirmDelete = async (deletionReason) => {
    if (!deleteTarget || !activeId) return;
    setDeleteLoading(true);
    try {
      const res = await chatApi.remove(activeId, deleteTarget.id, deletionReason);
      upsertMessage(res?.data);
      if (pinnedMessage?.id === deleteTarget.id) setPinnedMessage(null);
      setDeleteTarget(null);
    } catch (err) {
      setError(err?.message || 'Unable to delete message');
    } finally {
      setDeleteLoading(false);
    }
  };

  const peerFirst = firstName(activeConversation?.peer?.fullName);
  const typingLabel = typingUserIds.length
    ? `${firstName(activeConversation?.peer?.fullName)} is typing…`
    : '';

  return (
    <div
      className={'tylo-chat' + (compact ? ' tylo-chat--compact' : '') + (mobileShowThread ? ' is-thread-open' : '')}
      data-unread={unreadTotal}
    >
      <aside className="tylo-chat-sidebar" aria-label="Conversations">
        <div className="tylo-chat-toolbar">
          <label className="tylo-chat-search">
            <span className="sr-only">Search people or chats</span>
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search people"
              autoComplete="off"
            />
          </label>
        </div>

        {error ? (
          <div className="tylo-chat-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={refreshLists}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="tylo-chat-lists">
          {loadingList ? (
            <div className="tylo-chat-empty">Loading…</div>
          ) : (
            <>
              <section className="tylo-chat-section" aria-label="Recent chats">
                <div className="tylo-chat-section-head">
                  <h4>Chats</h4>
                  {unreadTotal > 0 ? <span className="tylo-chat-unread-pill">{unreadTotal}</span> : null}
                </div>
                {filteredConversations.length ? (
                  <ul className="tylo-chat-people">
                    {filteredConversations.map((row) => {
                      const name = firstName(row.peer?.fullName);
                      const unread = Number(row.unreadCount) || 0;
                      return (
                        <li key={row.id}>
                          <button
                            type="button"
                            className={
                              'tylo-chat-person'
                              + (row.id === activeId ? ' is-active' : '')
                              + (unread ? ' has-unread' : '')
                            }
                            onClick={() => openConversation(row)}
                          >
                            <span className="tylo-chat-avatar" aria-hidden="true">
                              {personInitials(row.peer?.fullName)}
                            </span>
                            <span className="tylo-chat-person-copy">
                              <strong>{name}</strong>
                              <small>{row.lastMessagePreview || 'No messages yet'}</small>
                            </span>
                            <span className="tylo-chat-person-meta">
                              {unread > 0 ? <span className="tylo-chat-badge">{unread > 99 ? '99+' : unread}</span> : null}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="tylo-chat-empty">
                    {searchQuery ? 'No matching chats.' : 'No chats yet. Search for a colleague.'}
                  </div>
                )}
              </section>

              {searchQuery || conversations.length === 0 || filteredDirectory.length > 0 ? (
                <section className="tylo-chat-section" aria-label="People">
                  <div className="tylo-chat-section-head">
                    <h4>People</h4>
                  </div>
                  {filteredDirectory.length ? (
                    <ul className="tylo-chat-people">
                      {filteredDirectory.map((person) => (
                        <li key={person.id}>
                          <button
                            type="button"
                            className="tylo-chat-person"
                            onClick={() => startChatWith(person)}
                          >
                            <span className="tylo-chat-avatar" aria-hidden="true">
                              {personInitials(person.fullName)}
                            </span>
                            <span className="tylo-chat-person-copy">
                              <strong>{firstName(person.fullName)}</strong>
                              <small>{person.designation || 'Start chat'}</small>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="tylo-chat-empty">No matching colleagues.</div>
                  )}
                </section>
              ) : null}
            </>
          )}
        </div>
      </aside>

      <section className="tylo-chat-thread" aria-label="Conversation">
        {activeConversation ? (
          <>
            <header className="tylo-chat-thread-head">
              <button
                type="button"
                className="tylo-chat-back"
                onClick={() => setMobileShowThread(false)}
                aria-label="Back to chats"
              >
                ←
              </button>
              <span className="tylo-chat-avatar tylo-chat-avatar--thread" aria-hidden="true">
                {personInitials(activeConversation.peer?.fullName)}
              </span>
              <div className="tylo-chat-thread-identity">
                <strong title={activeConversation.peer?.fullName || peerFirst}>{peerFirst}</strong>
                {activeConversation.peer?.designation ? (
                  <small>{activeConversation.peer.designation}</small>
                ) : null}
              </div>
            </header>

            {pinnedMessage ? (
              <div className="tylo-chat-pin-banner">
                <span className="tylo-chat-pin-banner__label">Pinned</span>
                <span className="tylo-chat-pin-banner__body">
                  {pinnedMessage.body || pinnedMessage.attachments?.[0]?.fileName || 'Attachment'}
                </span>
                <button
                  type="button"
                  className="tylo-chat-pin-banner__clear"
                  onClick={() => onPin(pinnedMessage, true)}
                >
                  Unpin
                </button>
              </div>
            ) : null}

            <div
              className="tylo-chat-thread-body"
              role="log"
              aria-live="polite"
              ref={threadBodyRef}
              onScroll={handleThreadScroll}
            >
              {loadingThread ? <div className="tylo-chat-empty">Loading messages…</div> : null}
              {!loadingThread && !messages.length ? (
                <div className="tylo-chat-thread-prompt">
                  <strong>Message {peerFirst}</strong>
                  <span>Say hello to start the conversation.</span>
                </div>
              ) : null}
              {messages.map((message, index) => {
                const mine = String(message.senderId) === selfId;
                const day = formatDayLabel(message.createdAt);
                const prevDay = index > 0 ? formatDayLabel(messages[index - 1].createdAt) : '';
                return (
                  <ChatBubble
                    key={message.id}
                    message={message}
                    mine={mine}
                    selfId={selfId}
                    peerId={activeConversation.peer?.id}
                    showDay={Boolean(day && day !== prevDay)}
                    dayLabel={day}
                    isPinned={pinnedMessage?.id === message.id}
                    onReply={(row) => { setReplyTo(row); setEditTarget(null); composerRef.current?.focus?.(); }}
                    onReact={onReact}
                    onEdit={(row) => { setEditTarget(row); setReplyTo(null); setDraft(row.body || ''); composerRef.current?.focus?.(); }}
                    onPin={onPin}
                    onDelete={(row) => setDeleteTarget(row)}
                  />
                );
              })}
              <div ref={threadEndRef} />
            </div>

            {typingLabel ? <div className="tylo-chat-typing">{typingLabel}</div> : null}

            {replyTo || editTarget ? (
              <div className="tylo-chat-composer-context">
                <div>
                  <strong>{editTarget ? 'Editing' : 'Replying'}</strong>
                  <span>{(editTarget || replyTo)?.body || 'Message'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => { setReplyTo(null); setEditTarget(null); if (editTarget) setDraft(''); }}
                  aria-label="Cancel"
                >
                  ×
                </button>
              </div>
            ) : null}

            {pendingFiles.length ? (
              <div className="tylo-chat-pending-files">
                {pendingFiles.map((file) => (
                  <span key={`${file.name}-${file.size}`}>{file.name}</span>
                ))}
                <button type="button" onClick={() => { setPendingFiles([]); if (fileInputRef.current) fileInputRef.current.value = ''; }}>
                  Clear
                </button>
              </div>
            ) : null}

            {mentionCandidates.length ? (
              <div className="tylo-chat-mention-menu" role="listbox">
                {mentionCandidates.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => insertMention(person)}
                  >
                    @{firstName(person.fullName)}
                    <small>{person.designation || person.email}</small>
                  </button>
                ))}
              </div>
            ) : null}

            <form
              className={'tylo-chat-composer' + (compact ? ' tylo-chat-composer--oneline' : '')}
              onSubmit={handleSend}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="sr-only"
                multiple
                onChange={(event) => {
                  const files = Array.from(event.target.files || []);
                  setPendingFiles(files.slice(0, 5));
                }}
              />
              <button
                type="button"
                className="tylo-chat-attach"
                aria-label="Attach files"
                title="Attach files"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending || Boolean(editTarget)}
              >
                +
              </button>
              {compact ? (
                <input
                  ref={composerRef}
                  type="text"
                  value={draft}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={editTarget ? 'Edit message' : 'Type a message'}
                  maxLength={4000}
                  aria-label="Type a message"
                  autoComplete="off"
                />
              ) : (
                <textarea
                  ref={composerRef}
                  rows={1}
                  value={draft}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={editTarget ? 'Edit message' : 'Type a message'}
                  maxLength={4000}
                  aria-label="Type a message"
                />
              )}
              <button
                type="submit"
                className="tylo-chat-send"
                disabled={(!draft.trim() && !pendingFiles.length) || sending}
                aria-label="Send"
                title="Send"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 20.4 21 12 3.4 3.6 3 10.2 15 12 3 13.8z" />
                </svg>
              </button>
            </form>
          </>
        ) : (
          <div className="tylo-chat-thread-empty">
            <div className="tylo-chat-thread-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5H7l-4 2.2.9-4.1A8.5 8.5 0 1 1 21 12z" />
              </svg>
            </div>
            <strong>Select a chat</strong>
            <span>Choose a conversation or search for a colleague.</span>
            <button
              type="button"
              className="tylo-chat-empty-cta"
              onClick={focusPeopleSearch}
            >
              Find people
            </button>
          </div>
        )}
      </section>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete message?"
        message="The message will be removed for everyone in this chat."
        confirmLabel="Delete"
        confirmVariant="danger"
        loading={deleteLoading}
        onCancel={() => (!deleteLoading ? setDeleteTarget(null) : null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
