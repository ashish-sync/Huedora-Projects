export const EMAIL_CENTRE_TABS = Object.freeze([
  { id: 'overview', label: 'Overview' },
  { id: 'policy', label: 'Policy' },
  { id: 'triggers', label: 'Triggers' },
  { id: 'templates', label: 'Templates' },
  { id: 'deliveries', label: 'Deliveries' },
]);

const TAB_IDS = new Set(EMAIL_CENTRE_TABS.map((t) => t.id));

export function parseEmailCentreTab(raw) {
  const id = String(raw || '').trim().toLowerCase();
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
