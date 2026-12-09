export const EMAIL_CENTRE_TABS = Object.freeze([
  { id: 'overview', label: 'Home', hint: 'Status and quick actions' },
  { id: 'triggers', label: 'Notifications', hint: 'What can email' },
  { id: 'deliveries', label: 'Activity', hint: 'Sent and failed mail' },
  { id: 'templates', label: 'Templates', hint: 'Message layouts' },
]);

const TAB_IDS = new Set(EMAIL_CENTRE_TABS.map((t) => t.id));

/** Legacy `?tab=policy` opens Home (limits moved there). */
export function parseEmailCentreTab(raw) {
  const id = String(raw || '').trim().toLowerCase();
  if (id === 'policy' || id === 'limits' || id === 'settings') return 'overview';
  return TAB_IDS.has(id) ? id : 'overview';
}

export function emptyEmailCentreSettings() {
  return {
    enabled: false,
    dailyQuota: 100,
    digest: { daily: true, weekly: true, monthly: true },
    adminNotes: '',
    directAdmin: { dailyLimit: 0, checkedAt: '', checkedBy: '', notes: '' },
  };
}

export function settingsFromOverview(data = {}) {
  return {
    enabled: data.settings?.enabled === true,
    dailyQuota: Number(data.settings?.dailyQuota || 100) || 100,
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

export function deliveryStatusTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'sent' || s === 'delivered') return 'ok';
  if (s === 'failed') return 'danger';
  if (s === 'queued' || s === 'deferred') return 'warn';
  return 'neutral';
}

export function triggerLevelTone(level) {
  const s = String(level || '').toLowerCase();
  if (s === 'critical') return 'danger';
  if (s === 'important') return 'warn';
  return 'neutral';
}

export function triggerLevelLabel(level) {
  const s = String(level || '').toLowerCase();
  if (s === 'critical') return 'Urgent';
  if (s === 'important') return 'Important';
  if (s === 'routine') return 'Routine';
  return level || 'Other';
}

export function emailModeLabel(mode) {
  const s = String(mode || '').toLowerCase();
  if (s === 'immediate') return 'Sends right away';
  if (s === 'digest') return 'Included in a digest';
  if (s === 'disabled') return 'Email off by default';
  return mode || 'Not set';
}
