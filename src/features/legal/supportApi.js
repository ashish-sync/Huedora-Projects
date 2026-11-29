import { apiUrl, loadStoredToken } from '../../shared/api.js';

async function parseJson(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message || body?.message || 'Request failed');
    err.status = res.status;
    err.code = body?.error?.code;
    throw err;
  }
  return body?.data !== undefined ? body.data : body;
}

function authHeaders() {
  const headers = {};
  const access = loadStoredToken?.() || null;
  if (access) headers.Authorization = `Bearer ${access}`;
  return headers;
}

export const supportApi = {
  async meta() {
    const res = await fetch(apiUrl('/api/v1/support/meta'), { credentials: 'include' });
    return parseJson(res);
  },

  async lookupTicket(ticketRef, email) {
    const q = new URLSearchParams();
    if (email) q.set('email', email);
    const res = await fetch(
      apiUrl(`/api/v1/support/tickets/${encodeURIComponent(ticketRef)}${q.toString() ? `?${q}` : ''}`),
      { credentials: 'include' },
    );
    return parseJson(res);
  },

  async submit(formValues, file) {
    const fd = new FormData();
    Object.entries(formValues || {}).forEach(([key, value]) => {
      if (value == null || value === '') return;
      fd.append(key, String(value));
    });
    if (file) fd.append('attachment', file);

    const res = await fetch(apiUrl('/api/v1/support/requests'), {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: fd,
    });
    return parseJson(res);
  },
};
