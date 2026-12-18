import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import DeleteConfirmDialog from '../../components/ui/DeleteConfirmDialog.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import TimeInput from '../../components/ui/TimeInput.jsx';
import { useAuth } from '../../shared/auth.jsx';
import { apiUrl } from '../../shared/config.js';
import { normalizeTimeOfDay, toApiDateValue, todayIso, formatDate, formatDateTime } from '../../shared/dateFormat.js';
import { buzzApi } from './buzzApi.js';
import { insertAtCaret } from './media/insertAtCaret.js';
import MediaPicker, { MediaPickerButtons } from './media/MediaPicker.jsx';
import PostMedia from './media/PostMedia.jsx';
import './buzz.css';

const MAX_BODY_LENGTH = 2000;
const MAX_OPTION_LENGTH = 80;

/** Combine YYYY-MM-DD + HH:mm into an Asia/Kolkata ISO timestamp. */
function combinePollClosesAt(dateValue, timeValue) {
  const date = toApiDateValue(dateValue);
  const time = normalizeTimeOfDay(timeValue);
  if (!date || !time) return null;
  return `${date}T${time}:00+05:30`;
}

function formatPollClosesAt(iso) {
  if (!iso) return '';
  const ms = Date.parse(String(iso));
  if (!Number.isFinite(ms)) return '';
  return formatDateTime(new Date(ms));
}

function splitClosesAt(iso) {
  const ms = Date.parse(String(iso || ''));
  if (!Number.isFinite(ms)) return { date: todayIso(), time: '23:59' };
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const get = (type) => parts.find((p) => p.type === type)?.value || '';
    return {
      date: `${get('year')}-${get('month')}-${get('day')}`,
      time: `${get('hour')}:${get('minute')}`,
    };
  } catch {
    return { date: todayIso(), time: '23:59' };
  }
}

function currentUserId(user) {
  return String(user?.id || user?._id || '').trim();
}

function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function formatWhen(iso) {
  if (!iso) return '';
  const ms = Date.parse(String(iso));
  if (!Number.isFinite(ms)) return '';
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(new Date(ms));
}

function CreatedByLine({ post }) {
  const action = post?.type === 'poll'
    ? 'created a poll'
    : post?.type === 'announcement'
      ? 'created an announcement'
      : 'created a post';
  const anonymous = post?.isAnonymous === true || post?.author?.isAnonymous === true;
  const name = anonymous
    ? 'Chhupa Rustam'
    : (String(post?.author?.fullName || 'Colleague').trim() || 'Colleague');
  const when = formatWhen(post?.createdAt) || 'recently';
  return (
    <p className="tylo-buzz-card__byline">
      <strong className="tylo-buzz-card__byline-name">{name}</strong>
      {` ${action} · `}
      <span className="tylo-buzz-card__byline-time">{when}</span>
    </p>
  );
}

function IconBox() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
      <path d="M3 8.5 12 14l9-5.5" />
      <path d="M12 14v7" />
    </svg>
  );
}

function IconPost() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconPoll() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19V9" />
      <path d="M10 19V5" />
      <path d="M16 19v-7" />
      <path d="M22 19H2" />
    </svg>
  );
}

function IconHeart({ filled }) {
  return filled ? (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 21s-7.2-4.6-9.5-8.2C.4 9.7 1.8 6 5.2 5.3c2-.4 3.8.6 4.8 2.1 1-1.5 2.8-2.5 4.8-2.1 3.4.7 4.8 4.4 2.7 7.5C19.2 16.4 12 21 12 21z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-7.2-4.6-9.5-8.2C.4 9.7 1.8 6 5.2 5.3c2-.4 3.8.6 4.8 2.1 1-1.5 2.8-2.5 4.8-2.1 3.4.7 4.8 4.4 2.7 7.5C19.2 16.4 12 21 12 21z" />
    </svg>
  );
}

function IconComment() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
    </svg>
  );
}

function IconEye() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function IconAttach() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="m21 15-4.5-4.5L7 20" />
    </svg>
  );
}

/** Anonymous / Chhupa Rustam mark — hat + shades silhouette. */
function IconAnonymous() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10c2.5-4 5-6 8-6s5.5 2 8 6" />
      <path d="M3 12h18" />
      <path d="M7 12c.4 1.4 1.8 2.4 3.5 2.4h3c1.7 0 3.1-1 3.5-2.4" />
      <path d="M8.2 16.2 7 20" />
      <path d="M15.8 16.2 17 20" />
    </svg>
  );
}

function IconMore() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="12" cy="19" r="1.6" />
    </svg>
  );
}

function PostImages({ attachments, compact = false }) {
  const images = Array.isArray(attachments) ? attachments.filter((row) => row?.url) : [];
  if (!images.length) return null;
  if (compact) {
    const [first] = images;
    const firstUrl = apiUrl(first.url);
    return (
      <a
        href={firstUrl}
        target="_blank"
        rel="noreferrer"
        className="tylo-buzz-image tylo-buzz-image--compact"
        title={first.fileName || 'Image'}
      >
        <img src={firstUrl} alt={first.fileName || 'Post image'} loading="lazy" />
        {images.length > 1 ? <span className="tylo-buzz-image-count">+{images.length - 1}</span> : null}
      </a>
    );
  }
  return (
    <div className={`tylo-buzz-images tylo-buzz-images--${Math.min(images.length, 4)}`}>
      {images.slice(0, 4).map((img) => {
        const imageUrl = apiUrl(img.url);
        return (
          <a
            key={img.fileId || img.url}
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            className="tylo-buzz-image"
            title={img.fileName || 'Image'}
          >
            <img src={imageUrl} alt={img.fileName || 'Post image'} loading="lazy" />
          </a>
        );
      })}
    </div>
  );
}

function PollBlock({ post, onVote, disabled, compact = false }) {
  const poll = post?.poll;
  const allowMultiple = Boolean(poll?.allowMultiple);
  const isClosed = Boolean(poll?.isClosed);
  const myOptionIds = Array.isArray(poll?.myOptionIds)
    ? poll.myOptionIds
    : poll?.myOptionId
      ? [poll.myOptionId]
      : [];
  const hasVoted = myOptionIds.length > 0;
  const myOptionsKey = myOptionIds.slice().sort().join('|');
  const [pendingIds, setPendingIds] = useState(myOptionIds);
  const [editing, setEditing] = useState(!hasVoted && !isClosed);

  useEffect(() => {
    setPendingIds(myOptionIds);
    setEditing(!hasVoted && !isClosed);
    // Reset local edit state when the server poll payload changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- myOptionsKey captures selection identity
  }, [post?.id, poll?.isClosed, myOptionsKey]);

  if (!poll?.options?.length) return null;

  const showResults = isClosed || (hasVoted && !editing);
  const voterLabel = `${poll.voterCount || 0} vote${(poll.voterCount || 0) === 1 ? '' : 's'}`;
  const closesLabel = formatPollClosesAt(poll.closesAt);
  const compactGrid = compact && (poll.options?.length || 0) >= 4;

  function togglePending(optionId) {
    if (!allowMultiple) {
      setPendingIds([optionId]);
      return;
    }
    setPendingIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  async function submitVote() {
    if (!pendingIds.length) return;
    if (allowMultiple) await onVote?.({ optionIds: pendingIds });
    else await onVote?.({ optionId: pendingIds[0] });
    setEditing(false);
  }

  return (
    <div
      className={`tylo-buzz-poll${compact ? ' tylo-buzz-poll--compact' : ''}${compactGrid ? ' tylo-buzz-poll--compact-grid' : ''}`}
      role="group"
      aria-label="Poll options"
    >
      {poll.options.map((opt) => {
        const selected = showResults
          ? myOptionIds.includes(opt.id)
          : pendingIds.includes(opt.id);
        const voters = Array.isArray(opt.voters) ? opt.voters : [];
        return (
          <div key={opt.id} className="tylo-buzz-poll-option-wrap">
            <button
              type="button"
              className={`tylo-buzz-poll-option${selected ? ' is-selected' : ''}`}
              disabled={disabled || isClosed || showResults}
              onClick={() => togglePending(opt.id)}
              aria-pressed={selected}
            >
              {showResults ? (
                <span className="tylo-buzz-poll-option__bar" style={{ width: `${opt.percent || 0}%` }} />
              ) : null}
              <span className="tylo-buzz-poll-option__label">
                {allowMultiple && !showResults ? (
                  <span className={`tylo-buzz-poll-check${selected ? ' is-on' : ''}`} aria-hidden="true" />
                ) : null}
                {opt.text}
              </span>
              {showResults ? (
                <span className="tylo-buzz-poll-option__pct">
                  {opt.votes || 0}
                  {' · '}
                  {opt.percent}%
                </span>
              ) : null}
            </button>
            {showResults && !compact && voters.length > 0 ? (
              <ul className="tylo-buzz-poll-voters" aria-label={`Voted for ${opt.text}`}>
                {voters.map((person) => (
                  <li
                    key={`${opt.id}-${person.id || person.fullName}`}
                    className="tylo-buzz-poll-voters__item"
                    title={[person.fullName, person.designation].filter(Boolean).join(' · ')}
                  >
                    <span className="tylo-buzz-avatar tylo-buzz-avatar--sm" aria-hidden="true">
                      {initials(person.fullName)}
                    </span>
                    <span className="tylo-buzz-poll-voters__name">{person.fullName || 'Colleague'}</span>
                    {person.designation ? (
                      <span className="tylo-buzz-poll-voters__role">{person.designation}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {showResults && !compact && voters.length === 0 ? (
              <p className="tylo-buzz-poll-voters-empty">No votes</p>
            ) : null}
          </div>
        );
      })}
      <div className="tylo-buzz-poll-meta">
        <span>
          {allowMultiple ? 'Multiple select' : 'Single select'}
          {' · '}
          {voterLabel}
          {hasVoted ? ' · You voted' : ''}
          {isClosed ? ' · Closed' : closesLabel ? ` · Open until ${closesLabel}` : ''}
        </span>
        {!isClosed && showResults ? (
          <button
            type="button"
            className="tylo-buzz-poll-change"
            disabled={disabled}
            onClick={() => {
              setPendingIds(myOptionIds);
              setEditing(true);
            }}
          >
            Change vote
          </button>
        ) : null}
        {!isClosed && editing ? (
          <button
            type="button"
            className="tylo-buzz-poll-submit"
            disabled={disabled || pendingIds.length === 0}
            onClick={submitVote}
          >
            {hasVoted ? 'Update vote' : 'Submit vote'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function PostCard({
  post,
  onLike,
  onOpen,
  onComment,
  onVote,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
  isOwner,
  busy,
}) {
  const isAnnouncement = post.type === 'announcement';
  const isPoll = post.type === 'poll';
  const hasPreviewMedia = post.type === 'post' && Array.isArray(post.attachments) && post.attachments.some((row) => row?.url);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const showManage = Boolean(canEdit || canDelete);
  const deleteLabel = isOwner ? 'Delete' : 'Take down';

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onDoc(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <li className="tylo-buzz-card">
      <div className="tylo-buzz-card__meta">
        <CreatedByLine post={post} />
        {showManage ? (
          <div className="tylo-buzz-card__menu" ref={menuRef}>
            <button
              type="button"
              className="tylo-buzz-card__menu-btn"
              aria-label="Post actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <IconMore />
            </button>
            {menuOpen ? (
              <div className="tylo-buzz-card__menu-pop" role="menu">
                {canEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit?.(post);
                    }}
                  >
                    Edit
                  </button>
                ) : null}
                {canDelete ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="is-danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete?.(post);
                    }}
                  >
                    {deleteLabel}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className={`tylo-buzz-card__content${hasPreviewMedia ? ' tylo-buzz-card__content--media' : ''}`}>
        {hasPreviewMedia ? <PostImages attachments={post.attachments} compact /> : null}
        <div className="tylo-buzz-card__content-main">
          {post.title && isAnnouncement ? <h3 className="tylo-buzz-card__title">{post.title}</h3> : null}
          {post.body ? (
            <p className={`tylo-buzz-card__body tylo-buzz-card__body--preview${isPoll ? ' tylo-buzz-card__body--poll' : ''}`}>
              {post.body}
            </p>
          ) : null}
          {!post.body && post.title && isPoll ? (
            <p className="tylo-buzz-card__body tylo-buzz-card__body--preview tylo-buzz-card__body--poll">{post.title}</p>
          ) : null}
        </div>
        {!hasPreviewMedia ? <PostImages attachments={post.attachments} /> : null}
        {post.media ? <div className="tylo-buzz-card__media"><PostMedia media={post.media} /></div> : null}
        {isPoll ? <PollBlock post={post} onVote={onVote} disabled={busy} compact /> : null}
      </div>
      {!isPoll && Array.isArray(post.recentComments) && post.recentComments.length > 0 ? (
        <ul className="tylo-buzz-card-comments" aria-label="Recent comments">
          {post.recentComments.slice(-2).map((comment) => (
            <li key={comment.id} className="tylo-buzz-card-comments__item">
              <span className="tylo-buzz-card-comments__name">{comment.author?.fullName || 'Colleague'}</span>
              <span className="tylo-buzz-card-comments__text">{comment.body || ''}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="tylo-buzz-card__actions">
        <button
          type="button"
          className={`tylo-buzz-action${post.likedByMe ? ' is-active' : ''}`}
          onClick={() => onLike?.(post)}
          disabled={busy}
          aria-pressed={Boolean(post.likedByMe)}
          aria-label={post.likedByMe ? 'Unlike' : 'Like'}
        >
          <IconHeart filled={post.likedByMe} />
          <span>{post.likeCount || 0}</span>
        </button>
        <button
          type="button"
          className="tylo-buzz-action"
          onClick={() => onComment?.(post)}
          aria-label={`Comment on post (${post.commentCount || 0})`}
        >
          <IconComment />
          <span>{post.commentCount || 0}</span>
        </button>
        <button
          type="button"
          className="tylo-buzz-action"
          onClick={() => onOpen?.(post)}
        >
          View
        </button>
        <span className="tylo-buzz-action tylo-buzz-action--views" aria-label={`${post.viewCount || 0} views`}>
          <IconEye />
          <span>{post.viewCount || 0}</span>
        </span>
      </div>
    </li>
  );
}

function CreateModal({ mode, open, onClose, onCreated, onUpdated, editPost = null }) {
  const titleId = useId();
  const fileInputRef = useRef(null);
  const [body, setBody] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [pollMode, setPollMode] = useState('single');
  const [closesDate, setClosesDate] = useState('');
  const [closesTime, setClosesTime] = useState('23:59');
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [pendingImages, setPendingImages] = useState([]);
  const [media, setMedia] = useState(null);
  const [pickerTab, setPickerTab] = useState(null);
  const pickerId = useId();
  const bodyRef = useRef(null);
  const optionRefs = useRef([]);
  /** Where emoji go: 'body' or a poll option index, whichever was typed in last. */
  const emojiTargetRef = useRef('body');
  const [chhupaRustam, setChhupaRustam] = useState(false);
  const chhupaRustamRef = useRef(false);
  const composerSessionRef = useRef('');
  const wasOpenRef = useRef(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(editPost?.id);
  const pollHasVotes = Number(editPost?.poll?.voterCount || 0) > 0;
  const editPostId = editPost?.id || '';
  const editIsAnonymous = Boolean(editPost?.isAnonymous);
  const editAllowMultiple = Boolean(editPost?.poll?.allowMultiple);
  const editClosesAt = editPost?.poll?.closesAt || '';
  const editBody = editPost?.id ? String(editPost.body || '') : '';

  function setAnonymousMode(next) {
    const value = Boolean(next);
    chhupaRustamRef.current = value;
    setChhupaRustam(value);
  }

  function toggleAnonymousMode(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    setChhupaRustam((prev) => {
      const next = !prev;
      chhupaRustamRef.current = next;
      return next;
    });
  }

  useEffect(() => {
    if (!open) {
      composerSessionRef.current = '';
      wasOpenRef.current = false;
      return;
    }
    // Initialize on open edge (and when create/edit session identity changes).
    // Do not re-init on unrelated parent re-renders — that wiped Chhupa in CI.
    const sessionKey = editPostId ? `edit:${editPostId}:${mode}` : `create:${mode}`;
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (!justOpened && composerSessionRef.current === sessionKey) return;
    composerSessionRef.current = sessionKey;

    setPendingImages((prev) => {
      prev.forEach((row) => {
        if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl);
      });
      return [];
    });
    setPickerTab(null);
    setMedia(editPost?.media || null);
    emojiTargetRef.current = 'body';
    if (editPostId) {
      setBody(editBody);
      const pollOpts = Array.isArray(editPost?.poll?.options) ? editPost.poll.options : [];
      setOptions(pollOpts.length ? pollOpts.map((o) => o.text || '') : ['', '']);
      setPollMode(editAllowMultiple ? 'multiple' : 'single');
      const split = splitClosesAt(editClosesAt);
      setClosesDate(split.date);
      setClosesTime(split.time);
      setExistingAttachments(Array.isArray(editPost?.attachments) ? editPost.attachments : []);
      setAnonymousMode(editIsAnonymous);
    } else {
      setBody('');
      setOptions(['', '']);
      setPollMode('single');
      setClosesDate(todayIso());
      setClosesTime('23:59');
      setExistingAttachments([]);
      // Once per open session only (guarded above). Needed because create-* key stays
      // mounted while closed, so Chhupa state can otherwise stick across opens.
      setAnonymousMode(false);
    }
    setError('');
    setSaving(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [
    open,
    mode,
    editPostId,
    editBody,
    editIsAnonymous,
    editAllowMultiple,
    editClosesAt,
    editPost,
  ]);

  useEffect(() => () => {
    pendingImages.forEach((row) => {
      if (row?.previewUrl) URL.revokeObjectURL(row.previewUrl);
    });
  }, [pendingImages]);

  if (!open) return null;

  const isPoll = mode === 'poll' || editPost?.type === 'poll';
  const title = isEditing
    ? (isPoll ? 'Edit poll' : 'Edit post')
    : (isPoll ? 'Create poll' : 'Create post');
  const imageSlotsUsed = existingAttachments.length + pendingImages.length;

  function insertEmoji(emoji) {
    const index = emojiTargetRef.current;
    const intoOption = isPoll && Number.isInteger(index) && index < options.length;
    const field = intoOption ? optionRefs.current[index] : bodyRef.current;
    const result = insertAtCaret(intoOption ? options[index] : body, emoji, {
      start: field?.selectionStart,
      end: field?.selectionEnd,
      maxLength: intoOption ? MAX_OPTION_LENGTH : MAX_BODY_LENGTH,
    });
    if (!result) {
      setError('No room left for another emoji there.');
      return;
    }
    setError('');
    if (intoOption) setOptions(options.map((text, i) => (i === index ? result.value : text)));
    else setBody(result.value);
    // Leave the caret after the emoji, so the next one (or typing) carries on from there
    window.requestAnimationFrame(() => field?.setSelectionRange(result.caret, result.caret));
  }

  function closePicker() {
    setPickerTab(null);
    bodyRef.current?.focus({ preventScroll: true });
  }

  function chooseMedia(next) {
    setMedia(next);
    setError('');
    closePicker();
  }

  /** Escape closes the picker first, then (next press) the window. */
  function handlePickerEscape(event) {
    if (event.key !== 'Escape' || !pickerTab) return;
    event.preventDefault();
    event.stopPropagation();
    closePicker();
  }

  function addImages(fileList) {
    const incoming = Array.from(fileList || []).filter((file) => String(file.type || '').startsWith('image/'));
    if (!incoming.length) {
      setError('Choose image files (JPEG, PNG, GIF, or WebP).');
      return;
    }
    setError('');
    setPendingImages((prev) => {
      const room = Math.max(0, 4 - existingAttachments.length - prev.length);
      const next = incoming.slice(0, room).map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...next].slice(0, Math.max(0, 4 - existingAttachments.length));
    });
  }

  function removePendingImage(id) {
    setPendingImages((prev) => {
      const target = prev.find((row) => row.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((row) => row.id !== id);
    });
  }

  function removeExistingAttachment(fileId) {
    setExistingAttachments((prev) => prev.filter((row) => (row.fileId || row.url) !== fileId));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      let payload;
      if (isPoll) {
        const pollClosesAt = combinePollClosesAt(closesDate, closesTime);
        if (!pollClosesAt) {
          setError('Choose when the poll closes (date and time).');
          setSaving(false);
          return;
        }
        if (Date.parse(pollClosesAt) <= Date.now()) {
          setError('Poll close time must be in the future.');
          setSaving(false);
          return;
        }
        payload = {
          type: 'poll',
          body: body.trim(),
          pollClosesAt,
          media,
        };
        if (!pollHasVotes) {
          payload.pollMode = pollMode;
          payload.pollOptions = options.map((text) => ({ text: text.trim() })).filter((o) => o.text);
        }
      } else {
        if (!body.trim() && !existingAttachments.length && !pendingImages.length && !media) {
          setError('Write an update, or add an image, sticker or GIF.');
          setSaving(false);
          return;
        }
        let uploaded = [];
        if (pendingImages.length) {
          const res = await buzzApi.uploadImages(pendingImages.map((row) => row.file));
          uploaded = Array.isArray(res?.data) ? res.data : [];
        }
        payload = {
          type: 'post',
          body: body.trim(),
          attachments: [...existingAttachments, ...uploaded],
          media,
        };
      }
      // Always send explicit flag on create (ref avoids stale state if publish races the toggle).
      if (!isEditing) {
        payload.isAnonymous = Boolean(chhupaRustamRef.current);
      }
      if (isEditing) {
        const { data } = await buzzApi.update(editPost.id, payload);
        onUpdated?.(data);
      } else {
        const { data } = await buzzApi.create(payload);
        onCreated?.(data);
      }
      onClose?.();
    } catch (err) {
      setError(err?.message || (isEditing ? 'Could not save changes.' : 'Could not publish. Try again.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName={`modal-card tylo-buzz-modal${isPoll ? ' tylo-buzz-modal--poll' : ''}`}
    >
      <div className="tylo-buzz-modal__head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="tylo-buzz-modal__close" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>
      <form className="tylo-buzz-modal__form" onSubmit={handleSubmit} onKeyDown={handlePickerEscape}>
        <div className="tylo-buzz-modal__body">
          <div className={`tylo-buzz-field${isPoll ? ' tylo-buzz-field--compact' : ''}`}>
            <label htmlFor="buzz-create-body">{isPoll ? 'Question' : 'What is happening?'}</label>
            <textarea
              id="buzz-create-body"
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onFocus={() => { emojiTargetRef.current = 'body'; }}
              maxLength={MAX_BODY_LENGTH}
              rows={isPoll ? 3 : 5}
              required={isPoll || (imageSlotsUsed === 0 && !media)}
              placeholder={isPoll ? 'Ask your team…' : 'Share an update with the company…'}
            />
          </div>
          {media ? (
            <div className="tylo-buzz-media-chosen">
              <PostMedia media={media} preview />
              <button
                type="button"
                className="tylo-buzz-attach-remove"
                onClick={() => setMedia(null)}
                aria-label={media.kind === 'gif' ? 'Remove GIF' : 'Remove sticker'}
              >
                ×
              </button>
            </div>
          ) : null}
          {!isPoll && (existingAttachments.length || pendingImages.length) ? (
            <div className="tylo-buzz-attach-previews" aria-label="Selected images">
              {existingAttachments.map((row) => {
                const imageUrl = apiUrl(row.url);
                return (
                  <div key={row.fileId || row.url} className="tylo-buzz-attach-preview">
                    <img src={imageUrl} alt={row.fileName || 'Image'} />
                    <button
                      type="button"
                      className="tylo-buzz-attach-remove"
                      onClick={() => removeExistingAttachment(row.fileId || row.url)}
                      aria-label={`Remove ${row.fileName || 'image'}`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              {pendingImages.map((row) => (
                <div key={row.id} className="tylo-buzz-attach-preview">
                  <img src={row.previewUrl} alt={row.file.name} />
                  <button
                    type="button"
                    className="tylo-buzz-attach-remove"
                    onClick={() => removePendingImage(row.id)}
                    aria-label={`Remove ${row.file.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {isPoll ? (
            <>
              <div className="tylo-buzz-field">
                <span className="tylo-buzz-field-label" id="buzz-poll-mode-label">
                  Voting type
                </span>
                <div
                  className="tylo-buzz-poll-mode"
                  role="radiogroup"
                  aria-labelledby="buzz-poll-mode-label"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={pollMode === 'single'}
                    className={`tylo-buzz-poll-mode-option${pollMode === 'single' ? ' is-active' : ''}`}
                    onClick={() => setPollMode('single')}
                    disabled={pollHasVotes}
                  >
                    Single select
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={pollMode === 'multiple'}
                    className={`tylo-buzz-poll-mode-option${pollMode === 'multiple' ? ' is-active' : ''}`}
                    onClick={() => setPollMode('multiple')}
                    disabled={pollHasVotes}
                  >
                    Multiple select
                  </button>
                </div>
                {pollHasVotes ? (
                  <p className="tylo-buzz-field-hint">Voting type and options lock after the first vote.</p>
                ) : null}
              </div>

              <div className="tylo-buzz-field">
                <span className="tylo-buzz-field-label">Open until</span>
                <div className="tylo-buzz-poll-closes">
                  <DateInput
                    label="Date"
                    value={closesDate}
                    onChange={setClosesDate}
                    min={todayIso()}
                    required
                  />
                  <TimeInput
                    label="Time"
                    value={closesTime}
                    onChange={setClosesTime}
                    required
                  />
                </div>
                <p className="tylo-buzz-field-hint">Voting closes at this date and time (IST).</p>
              </div>

              <div className="tylo-buzz-field">
                <div className="tylo-buzz-field-row">
                  <label htmlFor="buzz-poll-option-0">Options</label>
                  <span className="tylo-buzz-field-meta">{options.length}/6</span>
                </div>
                <div className="tylo-buzz-poll-editor">
                  {options.map((opt, idx) => (
                    <div key={idx} className="tylo-buzz-poll-editor__row">
                      <span className="tylo-buzz-poll-editor__index" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <input
                        id={idx === 0 ? 'buzz-poll-option-0' : undefined}
                        ref={(node) => { optionRefs.current[idx] = node; }}
                        onFocus={() => { emojiTargetRef.current = idx; }}
                        value={opt}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = e.target.value;
                          setOptions(next);
                        }}
                        maxLength={MAX_OPTION_LENGTH}
                        placeholder={`Option ${idx + 1}`}
                        required
                        disabled={pollHasVotes}
                      />
                      <button
                        type="button"
                        className="tylo-buzz-poll-editor__remove"
                        disabled={pollHasVotes || options.length <= 2}
                        onClick={() => {
                          emojiTargetRef.current = 'body';
                          setOptions(options.filter((_, i) => i !== idx));
                        }}
                        aria-label={`Remove option ${idx + 1}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="tylo-buzz-add-option"
                    disabled={pollHasVotes || options.length >= 6}
                    onClick={() => setOptions([...options, ''])}
                  >
                    + Add option
                  </button>
                </div>
              </div>
            </>
          ) : null}
          {isEditing && editPost?.isAnonymous ? (
            <p className="tylo-buzz-anonymous-note">Published as Chhupa Rustam</p>
          ) : null}
          {error ? <p className="tylo-buzz-form-error">{error}</p> : null}
        </div>
        <MediaPickerButtons
          openTab={pickerTab}
          onChange={setPickerTab}
          controls={pickerId}
          disabled={saving}
        />
        <div className="tylo-buzz-modal__foot">
          <div className="tylo-buzz-modal__foot-left">
            {!isPoll ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  onChange={(event) => {
                    addImages(event.target.files);
                    event.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="tylo-buzz-attach-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={saving || imageSlotsUsed >= 4}
                  aria-label="Attach images"
                  title={imageSlotsUsed >= 4 ? 'Up to 4 images' : 'Attach images'}
                >
                  <IconAttach />
                  <span>Attach</span>
                </button>
              </>
            ) : (
              <span className="tylo-buzz-modal__foot-note">
                {pollMode === 'multiple' ? 'Multiple answers allowed' : 'One answer per person'}
              </span>
            )}
            {!isEditing ? (
              <button
                type="button"
                className={`tylo-buzz-anon-toggle${chhupaRustam ? ' is-on' : ''}`}
                aria-pressed={chhupaRustam ? 'true' : 'false'}
                aria-label="Chhupa Rustam"
                title={chhupaRustam ? 'Posting as Chhupa Rustam (anonymous)' : 'Post as Chhupa Rustam (anonymous)'}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={toggleAnonymousMode}
                disabled={saving}
              >
                <IconAnonymous />
                <span>Chhupa Rustam</span>
              </button>
            ) : null}
          </div>
          <div className="tylo-buzz-modal__foot-right">
            <Button type="button" variant="secondary" size="compact" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="compact"
              loading={saving}
              loadingText={isEditing ? 'Saving…' : 'Publishing…'}
            >
              {isEditing ? 'Save' : 'Publish'}
            </Button>
          </div>
        </div>
      </form>
      {pickerTab ? (
        // Outside the form on purpose: Enter in a picker search box must not publish
        <div className="tylo-buzz-picker-slot" onKeyDown={handlePickerEscape}>
          <MediaPicker
            id={pickerId}
            tab={pickerTab}
            onEmoji={insertEmoji}
            onMedia={chooseMedia}
            onClose={closePicker}
          />
        </div>
      ) : null}
    </ModalShell>
  );
}

const LIKED_BY_PREVIEW = 6;

function LikedByList({ people = [] }) {
  const [expanded, setExpanded] = useState(false);
  const likers = Array.isArray(people) ? people.filter(Boolean) : [];
  const likerKey = likers.map((person) => person.id || person.fullName || '').join('|');
  const overflow = likers.length > LIKED_BY_PREVIEW;
  const visible = expanded || !overflow ? likers : likers.slice(0, LIKED_BY_PREVIEW);
  const hiddenCount = Math.max(0, likers.length - LIKED_BY_PREVIEW);

  useEffect(() => {
    setExpanded(false);
  }, [likerKey]);

  if (!likers.length) {
    return <p className="tylo-buzz-likers-empty">No likes yet</p>;
  }

  return (
    <div className="tylo-buzz-likers" aria-label="Liked by">
      <div className="tylo-buzz-likers__head">
        <span className="tylo-buzz-likers__label">Liked by</span>
        <span className="tylo-buzz-likers__count">{likers.length}</span>
      </div>
      <ul className={`tylo-buzz-likers__list${expanded ? ' is-expanded' : ''}`}>
        {visible.map((person) => (
          <li
            key={person.id || person.fullName}
            className="tylo-buzz-likers__item"
            title={[person.fullName, person.designation].filter(Boolean).join(' · ')}
          >
            <span className="tylo-buzz-avatar tylo-buzz-avatar--sm" aria-hidden="true">
              {initials(person.fullName)}
            </span>
            <span className="tylo-buzz-likers__name">{person.fullName || 'Colleague'}</span>
          </li>
        ))}
      </ul>
      {overflow ? (
        <button
          type="button"
          className="tylo-buzz-likers__more"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? 'Show less' : `Show all (${hiddenCount} more)`}
        </button>
      ) : null}
    </div>
  );
}

function DetailModal({ postId, open, onClose, onPostUpdated }) {
  const titleId = useId();
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Keep latest callback without re-fetching when parent re-creates upsertPost
  // (that loop was causing the view modal to flicker and re-count views).
  const onPostUpdatedRef = useRef(onPostUpdated);
  onPostUpdatedRef.current = onPostUpdated;

  useEffect(() => {
    if (!open || !postId) {
      setPost(null);
      setComments([]);
      setCommentsError('');
      setDraft('');
      setError('');
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setCommentsError('');
    setDraft('');
    (async () => {
      try {
        const postRes = await buzzApi.get(postId, { view: true });
        if (cancelled) return;
        setPost(postRes.data);
        onPostUpdatedRef.current?.(postRes.data);
        try {
          const commentsRes = await buzzApi.comments(postId);
          if (cancelled) return;
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : []);
        } catch (commentsErr) {
          if (cancelled) return;
          setComments([]);
          setCommentsError(commentsErr?.message || 'Could not load comments');
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Could not load post');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, postId]);

  if (!open) return null;

  async function handleComment(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !postId) return;
    setSaving(true);
    setError('');
    try {
      const res = await buzzApi.comment(postId, body);
      setComments((prev) => [...prev, res.data]);
      setDraft('');
      if (res.post) {
        setPost(res.post);
        onPostUpdated?.(res.post);
      }
    } catch (err) {
      setError(err?.message || 'Could not add comment');
    } finally {
      setSaving(false);
    }
  }

  async function handleLike() {
    if (!post) return;
    try {
      const { data } = await buzzApi.like(post.id);
      setPost(data);
      onPostUpdated?.(data);
    } catch {
      /* ignore */
    }
  }

  async function handleVote(choice) {
    if (!post) return;
    try {
      const { data } = await buzzApi.vote(post.id, choice);
      setPost(data);
      onPostUpdated?.(data);
    } catch {
      /* ignore */
    }
  }

  const detailTitle = post?.type === 'poll'
    ? 'Poll'
    : post?.type === 'announcement'
      ? 'Announcement'
      : 'Post';

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName={`modal-card tylo-buzz-modal tylo-buzz-modal--detail${post?.type === 'poll' ? ' tylo-buzz-modal--poll' : ''}`}
    >
      <div className="tylo-buzz-modal__head">
        <h2 id={titleId}>{detailTitle}</h2>
        <button type="button" className="tylo-buzz-modal__close" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>
      <div className="tylo-buzz-modal__body tylo-buzz-modal__body--detail">
        {loading ? <div className="tylo-buzz-loading">Loading…</div> : null}
        {!loading && post ? (
          <>
            <div className="tylo-buzz-detail-post">
              <div className="tylo-buzz-card__meta">
                <CreatedByLine post={post} />
              </div>
              {post.title && post.type === 'announcement' ? <h3 className="tylo-buzz-card__title">{post.title}</h3> : null}
              {post.body ? <p className="tylo-buzz-card__body">{post.body}</p> : null}
              {!post.body && post.title && post.type === 'poll' ? <p className="tylo-buzz-card__body">{post.title}</p> : null}
              <PostImages attachments={post.attachments} />
              <PostMedia media={post.media} />
              {post.type === 'poll' ? <PollBlock post={post} onVote={handleVote} /> : null}
              <div className="tylo-buzz-detail-toolbar" aria-label="Post engagement">
                <button
                  type="button"
                  className={`tylo-buzz-action${post.likedByMe ? ' is-active' : ''}`}
                  onClick={handleLike}
                  aria-pressed={Boolean(post.likedByMe)}
                  aria-label={post.likedByMe ? 'Unlike' : 'Like'}
                >
                  <IconHeart filled={post.likedByMe} />
                  <span>{post.likeCount || 0}</span>
                </button>
                <span className="tylo-buzz-action" aria-label={`${comments.length} comments`}>
                  <IconComment />
                  <span>{comments.length}</span>
                </span>
                <span className="tylo-buzz-action tylo-buzz-action--views" aria-label={`${post.viewCount || 0} views`}>
                  <IconEye />
                  <span>{post.viewCount || 0}</span>
                </span>
              </div>
              <LikedByList people={post.likedBy} />
            </div>

            <div className="tylo-buzz-comments">
              <h3 className="tylo-buzz-comments__title">Comments</h3>
              {comments.length === 0 ? (
                <p className="tylo-buzz-comments-empty">No comments yet — start the conversation.</p>
              ) : (
                <ul className="tylo-buzz-comment-list">
                  {comments.map((c) => (
                    <li key={c.id} className="tylo-buzz-comment">
                      <div className="tylo-buzz-comment__body">
                        <div className="tylo-buzz-comment__head">
                          <span className="tylo-buzz-avatar tylo-buzz-avatar--sm" aria-hidden="true">
                            {initials(c.author?.fullName)}
                          </span>
                          <div className="tylo-buzz-comment__who">
                            <span className="tylo-buzz-comment__name">{c.author?.fullName || 'Colleague'}</span>
                            {c.author?.designation ? (
                              <span className="tylo-buzz-comment__role">{c.author.designation}</span>
                            ) : null}
                          </div>
                          <span className="tylo-buzz-comment__time">{formatWhen(c.createdAt)}</span>
                        </div>
                        <p className="tylo-buzz-comment__text">{c.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {commentsError ? <p className="tylo-buzz-form-error">{commentsError}</p> : null}
              <form className="tylo-buzz-comment-compose" onSubmit={handleComment}>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a comment…"
                  maxLength={1000}
                  rows={1}
                  required
                />
                <Button type="submit" size="compact" loading={saving} disabled={!draft.trim()}>
                  Reply
                </Button>
              </form>
            </div>
          </>
        ) : null}
        {error ? <p className="tylo-buzz-form-error">{error}</p> : null}
      </div>
    </ModalShell>
  );
}

export default function BuzzPanel() {
  const { user, isSuperAdmin } = useAuth();
  const selfId = currentUserId(user);
  const superAdmin = Boolean(isSuperAdmin?.());
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [createMode, setCreateMode] = useState(null);
  const [editPost, setEditPost] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [busyId, setBusyId] = useState('');
  const menuRef = useRef(null);

  const feedAbortRef = useRef(null);

  const loadFeed = useCallback(async () => {
    feedAbortRef.current?.abort();
    const controller = new AbortController();
    feedAbortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await buzzApi.feed({ page: 1, limit: 30 }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setPosts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setError(err?.message || 'Could not load Buzz');
      setPosts([]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
    return () => feedAbortRef.current?.abort();
  }, [loadFeed]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onDoc(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const upsertPost = useCallback((next) => {
    if (!next?.id) return;
    setPosts((prev) => {
      const idx = prev.findIndex((p) => p.id === next.id);
      if (idx < 0) return [next, ...prev];
      const copy = [...prev];
      copy[idx] = { ...copy[idx], ...next };
      return copy;
    });
  }, []);

  async function handleLike(post) {
    setBusyId(post.id);
    try {
      const { data } = await buzzApi.like(post.id);
      upsertPost(data);
    } catch {
      /* ignore */
    } finally {
      setBusyId('');
    }
  }

  async function handleVote(post, choice) {
    setBusyId(post.id);
    try {
      const { data } = await buzzApi.vote(post.id, choice);
      upsertPost(data);
    } catch {
      /* ignore — PollBlock stays in edit mode if vote failed */
    } finally {
      setBusyId('');
    }
  }

  function isOwnerPost(post) {
    if (post?.isMine === true) return true;
    const authorId = String(post?.author?.id || post?.authorId || '').trim();
    return Boolean(selfId && authorId && authorId === selfId);
  }

  function canEditPost(post) {
    if (!post || post.type === 'poll') return false;
    return isOwnerPost(post);
  }

  function canDeletePost(post) {
    return isOwnerPost(post) || superAdmin;
  }

  function openEdit(post) {
    setCreateMode(null);
    setEditPost(post);
  }

  function openDetail(post) {
    setDetailId(post.id);
  }

  function closeEditor() {
    setCreateMode(null);
    setEditPost(null);
  }

  async function confirmDelete(deletionReason) {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await buzzApi.remove(deleteTarget.id, deletionReason);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      if (detailId === deleteTarget.id) setDetailId(null);
      if (editPost?.id === deleteTarget.id) setEditPost(null);
      setDeleteTarget(null);
    } catch (err) {
      setError(err?.message || 'Could not remove post');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="tylo-home-panel tylo-home-buzz-panel" aria-label="Buzz Box">
      <div className="tylo-home-card-head">
        <div className="tylo-home-card-head-left">
          <h2 className="tylo-home-card-title">Buzz Box</h2>
        </div>

        <div className="tylo-buzz-create-wrap" ref={menuRef}>
          <button
            type="button"
            className="tylo-buzz-create-btn"
            aria-label="Create"
            title="Create"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <IconBox />
          </button>
          {menuOpen ? (
            <div className="tylo-buzz-create-menu" role="menu" aria-label="Create">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setCreateMode('post');
                }}
              >
                <IconPost />
                Post
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setCreateMode('poll');
                }}
              >
                <IconPoll />
                Poll
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="tylo-home-buzz-body">
        {loading ? <div className="tylo-buzz-loading">Loading feed…</div> : null}
        {!loading && error ? <div className="tylo-buzz-error">{error}</div> : null}
        {!loading && !error && posts.length === 0 ? (
          <div className="tylo-home-buzz-empty">
            <strong>No posts yet</strong>
            <span>Be the first to share an update or start a poll for the team.</span>
          </div>
        ) : null}
        {!loading && !error && posts.length > 0 ? (
          <ul className="tylo-buzz-feed">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                busy={busyId === post.id}
                canEdit={canEditPost(post)}
                canDelete={canDeletePost(post)}
                isOwner={isOwnerPost(post)}
                onLike={handleLike}
                onOpen={openDetail}
                onComment={openDetail}
                onVote={(choice) => handleVote(post, choice)}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
              />
            ))}
          </ul>
        ) : null}
      </div>

      <CreateModal
        /* Keep a stable create-* key while closed so open does not remount via
           idle → create-post (CI was losing role=dialog mid Chhupa assertions). */
        key={editPost?.id ? `edit-${editPost.id}` : `create-${createMode || 'post'}`}
        mode={createMode || editPost?.type || 'post'}
        open={Boolean(createMode) || Boolean(editPost)}
        editPost={editPost}
        onClose={closeEditor}
        onCreated={(data) => upsertPost(data)}
        onUpdated={(data) => upsertPost(data)}
      />
      <DetailModal
        postId={detailId}
        open={Boolean(detailId)}
        onClose={() => {
          setDetailId(null);
        }}
        onPostUpdated={upsertPost}
      />
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          isOwnerPost(deleteTarget)
            ? (deleteTarget?.type === 'poll' ? 'Delete this poll?' : 'Delete this post?')
            : (deleteTarget?.type === 'poll' ? 'Take down this poll?' : 'Take down this post?')
        }
        message={
          isOwnerPost(deleteTarget)
            ? 'This removes it from Buzz Box for everyone. This cannot be undone.'
            : 'As Super Admin you can take this down for everyone. This cannot be undone.'
        }
        confirmLabel={isOwnerPost(deleteTarget) ? 'Delete' : 'Take down'}
        cancelLabel="Cancel"
        confirmVariant="danger"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />
    </section>
  );
}
