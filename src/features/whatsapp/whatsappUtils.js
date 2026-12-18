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

export const PURPOSE_OPTIONS = [
  { value: 'transactional', label: 'Transactional (updates, reminders)' },
  { value: 'marketing', label: 'Marketing (needs opt-in)' },
  { value: 'authentication', label: 'Authentication (one-time codes)' },
];

export const CONSENT_BASIS_OPTIONS = [
  { value: 'explicit_consent', label: 'They explicitly agreed to WhatsApp messages' },
  { value: 'requested_by_recipient', label: 'They asked us to message them' },
  { value: 'contractual_engagement', label: 'Needed for an engagement they are part of' },
];

const STATUS_META = {
  queued: { label: 'Queued', tone: 'pending', tick: '🕓' },
  sending: { label: 'Sending', tone: 'pending', tick: '🕓' },
  accepted: { label: 'Sent to WhatsApp', tone: 'pending', tick: '✓' },
  sent: { label: 'Sent', tone: 'ok', tick: '✓' },
  delivered: { label: 'Delivered', tone: 'ok', tick: '✓✓' },
  read: { label: 'Read', tone: 'read', tick: '✓✓' },
  failed: { label: 'Failed', tone: 'error', tick: '!' },
  ambiguous: { label: 'Not confirmed', tone: 'warning', tick: '?' },
  blocked: { label: 'Blocked', tone: 'error', tick: '⦸' },
  cancelled: { label: 'Cancelled', tone: 'muted', tick: '–' },
  received: { label: 'Received', tone: 'muted', tick: '' },
};

export function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'Unknown', tone: 'muted', tick: '' };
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
  return c.displayName || c.profileName || c.phone || c.phoneMasked || 'Unknown contact';
}

export function formatTime(iso, now = new Date()) {
  const d = new Date(iso || '');
  if (Number.isNaN(d.getTime())) return '';
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export const RECIPIENT_SOURCE_LABEL = {
  directory: 'Contact Directory',
  inbound: 'Messaged us',
  user: 'TYLO team member',
  external: 'External number',
};
