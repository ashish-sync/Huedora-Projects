/**
 * Email Centre navigation and presentation helpers (pure, unit-tested).
 *
 * Information architecture:
 *   Overview  — is email working, what needs attention, quick tools (read-mostly)
 *   Activity  — every email, searchable, with a detail view
 *   Client MIS — camp reports for clients: timing, recipients and format
 *   Rules     — every email TYLO ONE sends, with its on/off switch
 *   Templates — what the emails say, with a rendered preview
 *   Settings  — the only place configuration is edited, with one save bar
 */
export const EMAIL_CENTRE_TABS = Object.freeze([
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Activity' },
  { id: 'mis', label: 'Client MIS' },
  { id: 'rules', label: 'Notification rules' },
  { id: 'templates', label: 'Templates' },
  { id: 'settings', label: 'Settings' },
]);

const TAB_IDS = new Set(EMAIL_CENTRE_TABS.map((t) => t.id));

/** Old links keep working: ?tab=deliveries, ?tab=triggers, ?tab=policy … */
const LEGACY_TABS = Object.freeze({
  home: 'overview',
  deliveries: 'activity',
  triggers: 'rules',
  notifications: 'rules',
  policy: 'settings',
  limits: 'settings',
});

export function parseEmailCentreTab(raw) {
  const id = String(raw || '').trim().toLowerCase();
  if (TAB_IDS.has(id)) return id;
  return LEGACY_TABS[id] || 'overview';
}

export function emptyEmailCentreSettings() {
  return {
    enabled: false,
    dailyQuota: 100,
    hold: { mis: 15, direct: 2 },
    digest: { daily: true, weekly: true, monthly: true },
    adminNotes: '',
    directAdmin: { dailyLimit: 0, checkedAt: '', checkedBy: '', notes: '' },
  };
}

export function settingsFromOverview(data = {}) {
  return {
    enabled: data.settings?.enabled === true,
    dailyQuota: Number(data.settings?.dailyQuota || 100) || 100,
    hold: { mis: data.settings?.hold?.mis ?? 15, direct: data.settings?.hold?.direct ?? 2 },
    digest: {
      daily: data.settings?.digest?.daily !== false,
      weekly: data.settings?.digest?.weekly !== false,
      monthly: data.settings?.digest?.monthly !== false,
    },
    adminNotes: data.settings?.adminNotes || '',
    directAdmin: {
      dailyLimit: Number(data.settings?.directAdmin?.dailyLimit || 0) || 0,
      checkedAt: data.settings?.directAdmin?.checkedAt || '',
      checkedBy: data.settings?.directAdmin?.checkedBy || '',
      notes: data.settings?.directAdmin?.notes || '',
    },
  };
}

/** Comparable form of settings: numbers as numbers, trimmed text. */
function normalizedSettings(s = emptyEmailCentreSettings()) {
  return JSON.stringify({
    enabled: s.enabled === true,
    dailyQuota: Number(s.dailyQuota) || 0,
    hold: { mis: String(s.hold?.mis ?? ''), direct: String(s.hold?.direct ?? '') },
    digest: { daily: !!s.digest?.daily, weekly: !!s.digest?.weekly, monthly: !!s.digest?.monthly },
    adminNotes: String(s.adminNotes || '').trim(),
    directAdmin: {
      dailyLimit: Number(s.directAdmin?.dailyLimit) || 0,
      checkedBy: String(s.directAdmin?.checkedBy || '').trim(),
      notes: String(s.directAdmin?.notes || '').trim(),
    },
  });
}

export function settingsChanged(draft, saved) {
  return normalizedSettings(draft) !== normalizedSettings(saved);
}

/** Returns a message for the first invalid field, or ''. */
export function settingsError(s) {
  const quota = Number(s?.dailyQuota);
  if (!Number.isInteger(quota) || quota < 1) return 'Daily send limit must be a whole number of at least 1.';
  const hosting = Number(s?.directAdmin?.dailyLimit || 0);
  if (!Number.isInteger(hosting) || hosting < 0) return 'Hosting daily limit must be 0 or more.';
  if (hosting > 0 && quota > hosting) return `Daily send limit (${quota}) is above the hosting limit (${hosting}).`;
  const minutes = (value) => String(value ?? '').trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 60;
  if (s?.hold && !(minutes(s.hold.mis) && minutes(s.hold.direct))) return 'Holding time must be a whole number from 0 to 60 minutes.';
  return '';
}

/**
 * One headline for "is email working?" plus the single most useful next step.
 * action: 'settings' (open Settings), 'enable' (turn sending on), 'activity-failed', or null.
 */
export function emailHealth(overview, saved) {
  const stats = overview?.stats || {};
  const smtpOk = Boolean(stats.transportConfigured || overview?.settings?.smtp?.configured);
  if (!overview) return { tone: 'neutral', title: 'Checking email status…', detail: '', action: null };
  if (!smtpOk) {
    return {
      tone: 'danger',
      title: 'Email is not set up',
      detail: 'The mail server (SMTP) details are missing from the server environment, so nothing can be sent.',
      action: 'settings',
      actionLabel: 'See what is missing',
    };
  }
  if (!saved?.enabled) {
    return {
      tone: 'warn',
      title: 'Sending is paused',
      detail: `Emails are being kept in the queue (${stats.queued || 0} waiting). Nothing goes out until sending is turned on.`,
      action: 'enable',
      actionLabel: 'Turn sending on',
    };
  }
  if ((stats.failed || 0) > 0) {
    return {
      tone: 'warn',
      title: 'Sending, with some failures',
      detail: `${stats.failed} email${stats.failed === 1 ? '' : 's'} could not be delivered. Check the errors to see why.`,
      action: 'activity-failed',
      actionLabel: 'Review failures',
    };
  }
  return {
    tone: 'ok',
    title: 'Email is working',
    detail: 'Emails go out automatically, up to your daily limit.',
    action: null,
  };
}

export const DELIVERY_STATUSES = Object.freeze([
  { value: '', label: 'All' },
  { value: 'queued', label: 'Waiting' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
]);

export function deliveryStatusLabel(status) {
  const s = String(status || '').toLowerCase();
  return DELIVERY_STATUSES.find((o) => o.value && o.value === s)?.label || (s ? s[0].toUpperCase() + s.slice(1) : 'Unknown');
}

/** Groups that can be cleared in one go, and what that means for the people who would get them. */
export const CLEARABLE_GROUPS = Object.freeze([
  {
    status: 'queued',
    label: 'Clear waiting',
    noun: 'waiting',
    warning: 'They will be removed from the queue and will never be sent.',
  },
  {
    status: 'sent',
    label: 'Clear sent',
    noun: 'sent',
    warning: 'They will be removed from this list. People who received them keep their copy.',
  },
  {
    status: 'failed',
    label: 'Clear failed',
    noun: 'failed',
    warning: 'They will be removed from this list and will not be retried.',
  },
  {
    status: 'cancelled',
    label: 'Clear cancelled',
    noun: 'cancelled',
    warning: 'They will be removed from this list. They were never sent.',
  },
]);

/** The clear buttons for a filter: waiting and sent on All, otherwise just that group. */
export function clearableGroups(status) {
  return CLEARABLE_GROUPS.filter((g) => (status ? g.status === status : ['queued', 'sent'].includes(g.status)));
}

export function emailCount(count, noun = '') {
  return `${count} ${noun ? `${noun} ` : ''}email${count === 1 ? '' : 's'}`;
}

/** What to tell someone before they delete one email. */
export function deleteWarning(row) {
  const status = String(row?.status || '').toLowerCase();
  if (status === 'sent') return 'It will be removed from this list. People who received it keep their copy.';
  return 'It will be removed from this list and will not be sent.';
}

export function deliveryStatusTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'sent' || s === 'delivered') return 'ok';
  if (s === 'failed') return 'danger';
  if (s === 'queued' || s === 'deferred') return 'warn';
  return 'neutral';
}

export function deliveryRecipients(row) {
  const to = Array.isArray(row?.to) ? row.to : row?.to ? [row.to] : [];
  return to.filter(Boolean);
}

export function deliveryTitle(row) {
  return row?.subject || row?.templateCode || row?.triggerCode || 'Email';
}

/** Still on hold: it can be cancelled or sent early. */
export function isHeld(row, now = Date.now()) {
  return row?.status === 'queued' && !row.attempts && Boolean(row.heldUntil) && Date.parse(row.heldUntil) > now;
}

const NOT_FOR_CORRECTION = ['account-password-reset', 'account-security', 'system-alert'];

export function canCorrect(row) {
  return row?.status === 'sent' && !NOT_FOR_CORRECTION.includes(row.triggerCode);
}

/** Case-insensitive search across subject, recipients, template, rule and error. */
export function filterDeliveries(rows = [], query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) =>
    [deliveryTitle(row), ...deliveryRecipients(row), row.templateCode, row.triggerCode, row.lastError]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q)),
  );
}

export function triggerLevelTone(level) {
  const s = String(level || '').toLowerCase();
  if (s === 'critical') return 'danger';
  if (s === 'important') return 'warn';
  return 'neutral';
}

export function triggerLevelLabel(level) {
  const s = String(level || '').toLowerCase();
  if (s === 'critical') return 'Critical';
  if (s === 'important') return 'Important';
  if (s === 'formal') return 'Formal';
  return level || 'Other';
}

const CADENCE_LABEL = { daily: 'daily', weekly: 'weekly', monthly: 'monthly' };

/** How the rule emails people, in plain words. */
export function ruleDeliveryLabel(trigger) {
  if (!trigger?.emailEnabled) return 'Off';
  const mode = String(trigger.emailMode || '').toLowerCase();
  if (mode === 'immediate') return 'Right away';
  if (mode === 'digest') return `In a ${CADENCE_LABEL[trigger.digestCadence] || 'daily'} summary`;
  return 'On its schedule';
}

const RECIPIENT_LABEL = {
  account_owner: 'The account owner',
  super_admins: 'Super Admins',
  receiver: 'The document receiver',
  manual: 'Chosen by the sender',
  client_spoc: "The client's contacts (SPOC)",
  coordinators: 'Camp coordinators and managers',
  camp_admins: 'Admins who can see all camps',
  support_team: 'The support inbox',
  requester: 'The person who asked for help',
};

export function recipientRuleLabel(rule) {
  return RECIPIENT_LABEL[String(rule || '').toLowerCase()] || rule || 'Not set';
}

const MODULE_LABEL = {
  account: 'Account & Security',
  system: 'System Alerts',
  document: 'Document One',
  report: 'Reports',
  support: 'Support',
};

export function ruleModuleLabel(module) {
  return MODULE_LABEL[String(module || '').toLowerCase()] || (module ? String(module) : 'Other');
}

/** Groups rules by module, keeping the first-seen module order. */
export function groupRulesByModule(triggers = []) {
  const groups = new Map();
  for (const t of triggers) {
    const key = String(t.module || 'other').toLowerCase();
    if (!groups.has(key)) groups.set(key, { id: key, label: ruleModuleLabel(key), rules: [] });
    groups.get(key).rules.push(t);
  }
  return [...groups.values()];
}

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function templatePlaceholders(template) {
  const found = new Set(template?.placeholders || []);
  for (const field of [template?.subject, template?.html, template?.text]) {
    for (const m of String(field || '').matchAll(PLACEHOLDER)) found.add(m[1]);
  }
  return [...found];
}

const SAMPLE_VALUES = {
  actionUrl: 'https://example.com/login',
  minutes: '30',
  recipientName: 'Asha Verma',
  subject: 'Message from TYLO ONE',
  title: 'Message from TYLO ONE',
  message: 'This is where the message goes.',
  messageHtml: 'Your training certificate is ready for review and signature.',
  documentTypeLabel: 'Training Certificate',
  documentNumber: 'CRT-104233',
  closingText: 'Please review the document and complete the signature.',
  senderName: 'Rahul Mehta',
  actionButtonHtml: '<p style="margin:26px 0 0;"><span style="display:inline-block;padding:12px 22px;border-radius:4px;background:#1B2FA6;color:#FFFFFF;font-weight:600;">Open &amp; Sign Document</span></p>',
  actionText: 'Open & Sign Document: https://example.com/s/abc123',
  moduleLabel: 'Camp One',
  reference: 'CMP-1042',
  periodLabel: 'Saturday, 26-12-2026',
  digestHtml: '<ul><li>2 camps need approval</li><li>1 document was signed</li></ul>',
  digestText: '- 2 camps need approval\n- 1 document was signed',
  sentAt: '26-12-2026 10:30 AM',
};

/** Fills {{placeholders}} with sample values. `extra` is the template's own set, which the server builds like the real email. */
export function renderWithSamples(text, extra = {}) {
  const values = { ...SAMPLE_VALUES, ...extra };
  return String(text || '').replace(PLACEHOLDER, (whole, key) => (values[key] != null ? String(values[key]) : `[${key}]`));
}

export function templateDraft(template) {
  return {
    code: template?.code || '',
    subject: template?.subject || '',
    html: template?.html || '',
    text: template?.text || '',
  };
}

export function templateChanged(draft, template) {
  if (!template) return false;
  const a = templateDraft(template);
  return ['subject', 'html', 'text'].some((k) => a[k] !== draft[k]);
}

/** Pictures travel inside the sent email; a preview shows the website's copy of them. */
export function previewEmailHtml(html) {
  return String(html || '').replace(/"cid:tylo-([a-z0-9-]+)"/g, '"/brand/email/$1.png"');
}
