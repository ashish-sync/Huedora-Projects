import { api, apiFetch } from '../../shared/api.js';

const BASE = '/whatsapp';

function qs(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/**
 * WhatsApp Centre API. `send` requires an idempotency key that stays the same across
 * retries of one compose action (shared/api.js retries POSTs once on network errors).
 */
export const whatsappApi = {
  overview: () => api(`${BASE}/overview`),
  updateSettings: (body) => api(`${BASE}/settings`, { method: 'PATCH', body }),
  resumeDispatcher: () => api(`${BASE}/dispatcher/resume`, { method: 'POST' }),
  templates: (params) => api(`${BASE}/templates${qs(params)}`),
  syncTemplates: () => api(`${BASE}/templates/sync`, { method: 'POST' }),
  searchRecipients: (q) => api(`${BASE}/recipients/search${qs({ q })}`),
  previewRecipient: (body) => api(`${BASE}/recipients/preview`, { method: 'POST', body }),
  send: (body, idempotencyKey) =>
    api(`${BASE}/messages`, { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }),
  retryMessage: (id, reason) => api(`${BASE}/messages/${encodeURIComponent(id)}/retry`, { method: 'POST', body: { reason } }),
  conversations: (params) => api(`${BASE}/conversations${qs(params)}`),
  conversation: (id) => api(`${BASE}/conversations/${encodeURIComponent(id)}`),
  messages: (id, params) => api(`${BASE}/conversations/${encodeURIComponent(id)}/messages${qs(params)}`),
  /** A received photo, voice note or file, as a blob. */
  media: async (messageId) => {
    const res = await apiFetch(`${BASE}/messages/${encodeURIComponent(messageId)}/media`);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || 'This file could not be opened.');
    }
    return res.blob();
  },
  markAnswered: (id) => api(`${BASE}/conversations/${encodeURIComponent(id)}/answered`, { method: 'POST' }),
  /** An empty group sorts them automatically again. */
  setGroup: (id, group) => api(`${BASE}/conversations/${encodeURIComponent(id)}/group`, { method: 'POST', body: { group } }),
  markRead: (id) => api(`${BASE}/conversations/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  revealPhone: (id, reason) =>
    api(`${BASE}/conversations/${encodeURIComponent(id)}/reveal-phone`, { method: 'POST', body: { reason } }),
  consents: (waContactId) => api(`${BASE}/contacts/${encodeURIComponent(waContactId)}/consents`),
  optOut: (waContactId, reason) =>
    api(`${BASE}/contacts/${encodeURIComponent(waContactId)}/opt-out`, { method: 'POST', body: { reason } }),
  optIn: (waContactId, reason) =>
    api(`${BASE}/contacts/${encodeURIComponent(waContactId)}/opt-in`, { method: 'POST', body: { reason } }),
};
