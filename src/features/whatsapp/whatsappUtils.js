/** Pure helpers for the WhatsApp Centre UI (unit-tested). */

export const WA_PERMS = Object.freeze({
  READ: 'whatsapp:read',
  SEND: 'whatsapp:send',
  SEND_EXTERNAL: 'whatsapp:send-external',
  MANAGE: 'whatsapp:manage',
  PII: 'whatsapp:pii',
  CAMPAIGN_REQUEST: 'whatsapp:campaign:request',
  CAMPAIGN_APPROVE: 'whatsapp:campaign:approve',
});

export const WA_ANY_ACCESS = [WA_PERMS.READ, WA_PERMS.SEND, WA_PERMS.MANAGE];

/** Who a conversation is with; the server sorts them by number. */
export const GROUPS = [
  { id: 'hcw', label: 'HCW' },
  { id: 'client', label: 'Client' },
  { id: 'internal', label: 'Internal' },
  { id: 'unknown', label: 'Unknown' },
];

/** Why a template is sent follows from the category Meta approved it in. */
export function purposeOf(template) {
  return { MARKETING: 'marketing', AUTHENTICATION: 'authentication' }[template?.category] || 'transactional';
}

export const CONSENT_BASIS_OPTIONS = [
  { value: 'explicit_consent', label: 'They explicitly agreed to WhatsApp messages' },
  { value: 'requested_by_recipient', label: 'They asked us to message them' },
  { value: 'contractual_engagement', label: 'Needed for an engagement they are part of' },
];

const STATUS_META = {
  queued: { label: 'Waiting to send', tone: 'pending', icon: 'clock' },
  sending: { label: 'Sending', tone: 'pending', icon: 'clock' },
  accepted: { label: 'Sent', tone: 'pending', icon: 'tick' },
  sent: { label: 'Sent', tone: 'ok', icon: 'tick' },
  delivered: { label: 'Delivered', tone: 'ok', icon: 'ticks' },
  read: { label: 'Read', tone: 'read', icon: 'ticks' },
  failed: { label: 'Not delivered', tone: 'error', icon: 'alert' },
  ambiguous: { label: 'Not confirmed', tone: 'warning', icon: 'alert' },
  blocked: { label: 'Not sent', tone: 'error', icon: 'alert' },
  cancelled: { label: 'Cancelled', tone: 'muted', icon: '' },
  received: { label: 'Received', tone: 'muted', icon: '' },
};

export function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'Unknown', tone: 'muted', icon: '' };
}

/** Meta's error codes in plain words, with what to do. */
const META_ERRORS = {
  130472: 'WhatsApp chose not to deliver this message to them. Call them instead.',
  131026: 'This number is not on WhatsApp, or it cannot receive messages. Check the number or call them.',
  131042: 'There is a payment problem on the WhatsApp account. Ask an admin to check billing in Meta.',
  131047: 'More than 24 hours have passed since they last wrote. Send a template instead.',
  131049: 'WhatsApp held this back so they do not get too many messages. Try again tomorrow, or call them.',
  131050: 'They have stopped marketing messages from us.',
  132000: 'The number of details does not match the approved template.',
  132001: 'This template is not available at Meta any more. Refresh the templates and choose again.',
  132015: 'Meta has paused this template because of low quality. Use another one.',
  132016: 'Meta has switched this template off. Use another one.',
};

export function problemText(message) {
  if (message.blockedReason) return message.blockedReason;
  const { code, message: raw } = message.lastError || {};
  if (META_ERRORS[code]) return META_ERRORS[code];
  if (message.status === 'ambiguous') return 'WhatsApp did not confirm this message. It may have been delivered, so check before sending it again.';
  return raw ? `WhatsApp could not deliver this message (${raw}).` : 'WhatsApp could not deliver this message.';
}

/** Random idempotency key (one per compose action, reused for its retries). */
export function newIdempotencyKey() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return `ui-${c.randomUUID()}`;
  return `ui-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Light client-side phone check (the server is authoritative):
 * 10-digit Indian mobile, or +country code international.
 */
export function checkPhoneInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return { ok: false, message: 'Enter a mobile number' };
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) {
    if (digits.length < 8 || digits.length > 15) return { ok: false, message: 'International numbers have 8–15 digits' };
    return { ok: true, value: `+${digits}` };
  }
  const national = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.replace(/^0/, '');
  if (national.length !== 10 || !/^[6-9]/.test(national)) {
    return { ok: false, message: 'Enter a 10-digit Indian mobile number, or +country code' };
  }
  return { ok: true, value: national };
}

/** Number of template value fields to show, from the server-side analysis. */
export function templateFieldCounts(template) {
  const a = template?.analysis || {};
  return { body: Number(a.bodyParamCount) || 0, header: Number(a.headerParamCount) || 0 };
}

/**
 * What each blank in a template is, read from its own wording: "*Doctor Name:* Dr. {{2}}" is "Doctor Name".
 * @returns {string[]} one label per blank, in order
 */
export function templateFieldLabels(text) {
  const labels = [];
  for (const line of String(text || '').split('\n')) {
    const blanks = [...line.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1]));
    const label = /^\*([^*:]+):\*/.exec(line.trim())?.[1];
    for (const n of blanks) labels[n - 1] = blanks.length === 1 && label ? label : `Value ${n}`;
  }
  return Array.from(labels, (l, i) => l || `Value ${i + 1}`);
}

/** "camp_worker_released" → "Camp worker released" */
export function templateTitle(name) {
  const s = String(name || '').replace(/_/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** @returns {{ key: 'approved'|'review'|'rejected'|'other', label: string }} */
export function templateState(t) {
  if (t.remoteMissing) return { key: 'other', label: 'Deleted at Meta' };
  if (t.status === 'APPROVED') return { key: 'approved', label: 'Approved' };
  if (['PENDING', 'IN_APPEAL'].includes(t.status)) return { key: 'review', label: 'In review' };
  if (t.status === 'REJECTED') return { key: 'rejected', label: 'Rejected' };
  return { key: 'other', label: templateTitle(String(t.status || 'unknown').toLowerCase()) };
}

/** Replace {{n}} with values; unfilled placeholders stay visible. */
export function renderTemplate(text, values = []) {
  return String(text || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (whole, n) => {
    const v = values[Number(n) - 1];
    return v ? String(v) : whole;
  });
}

export function templatePreview(template, { params = [], headerParams = [] } = {}) {
  const a = template?.analysis || {};
  return {
    header: renderTemplate(a.headerText, headerParams),
    body: renderTemplate(a.bodyText, params),
    footer: a.footerText || '',
    buttons: a.buttons || [],
  };
}

/** Same rules the server enforces (Meta error 132018) — catch them before sending. */
export function templateValueError(value) {
  const v = String(value ?? '').trim();
  if (!v) return 'Required';
  if (/[\n\t]/.test(v)) return 'No line breaks or tabs';
  if (/ {5,}/.test(v)) return 'No more than four spaces in a row';
  if (v.length > 1024) return 'Too long';
  return '';
}

/** "Reply window: 3 h 12 m left" or null when closed. */
export function windowRemaining(expiresAt, now = Date.now()) {
  const ms = Date.parse(expiresAt || '') - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} m` : `${Math.max(1, m)} m`;
}

export function conversationTitle(conversation) {
  const c = conversation?.contact || {};
  return conversation?.knownAs?.name || c.displayName || c.profileName || c.phone || c.phoneMasked || 'Unknown contact';
}

const DAY_MS = 86_400_000;
const validDate = (iso) => {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "10:05 AM" */
export function formatClock(iso) {
  return validDate(iso)?.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) || '';
}

/** "Today", "Yesterday" or "Fri, 15-01-2027" */
export function formatDay(iso, now = new Date()) {
  const d = validDate(iso);
  if (!d) return '';
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === new Date(now.getTime() - DAY_MS).toDateString()) return 'Yesterday';
  const two = (n) => String(n).padStart(2, '0');
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })}, ${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** The time today, otherwise the day. */
export function formatTime(iso, now = new Date()) {
  const day = formatDay(iso, now);
  return day === 'Today' ? formatClock(iso) : day.replace(/^\w+, /, '');
}

/** How long someone has been waiting: "5 min", "3 h", "2 days". */
export function waitedFor(iso, now = Date.now()) {
  const minutes = Math.max(1, Math.floor((now - Date.parse(iso)) / 60_000));
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

export function initials(name) {
  const words = String(name || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  return words.length ? [words[0], words.length > 1 ? words.at(-1) : ''].map((w) => w.charAt(0).toUpperCase()).join('') : '#';
}

/** Who sent an outgoing message, as shown above it. */
export function senderLabel(m) {
  if (m.createdBy) return m.createdByName || 'Tylo team';
  return m.sourceModule === 'zen' ? 'Zen' : 'Automatic';
}

export const RECIPIENT_SOURCE_LABEL = {
  directory: 'Contact Directory',
  inbound: 'Messaged us',
  user: 'TYLO team member',
  external: 'External number',
};
