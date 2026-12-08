import { apiUrl } from '../../shared/api.js';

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

export const proofApi = {
  async verify({ certificateId, recipientName }) {
    const res = await fetch(apiUrl('/api/v1/proof/verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ certificateId, recipientName }),
    });
    return parseJson(res);
  },
};
