import { apiUrl } from '../../../shared/api.js';
import { isWaitLimited } from './waitLimit.js';

async function parseJson(res) {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || json?.message || 'Request failed');
    err.status = res.status;
    err.code = json?.error?.code;
    err.blockers = json?.error?.details?.blockers || json?.error?.blockers;
    throw err;
  }
  return json.data;
}

/** fetch, with a clear message when the phone has no connection or the network is too slow. */
async function request(url, options) {
  const stop = new AbortController();
  // Photos get longer than plain entries.
  const timer = isWaitLimited()
    ? setTimeout(() => stop.abort(), options?.body instanceof FormData ? 180000 : 45000)
    : null;
  try {
    return await fetch(url, { ...options, signal: stop.signal });
  } catch {
    if (stop.signal.aborted) {
      const slow = new Error('The network is too slow right now. Try again.');
      slow.code = 'SLOW';
      throw slow;
    }
    const err = new Error('No internet. Check your connection and try again.');
    err.code = 'OFFLINE';
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function send(method, path, body) {
  return request(apiUrl(path), {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).then(parseJson);
}
const linkPath = (token, ...rest) => ['/camp-execute', token, ...rest]
  .map((part, i) => (i ? encodeURIComponent(part) : part)).join('/');

/** Page opened from the WhatsApp consent link. */
export const campConsentApi = {
  load: (token) => send('GET', `/camp-consent/${encodeURIComponent(token)}`),
  answer: (token, agree) => send('POST', `/camp-consent/${encodeURIComponent(token)}/answer`, { agree }),
  withdraw: (token) => send('POST', `/camp-consent/${encodeURIComponent(token)}/withdraw`),
};

/** Page opened from "Give feedback" on WhatsApp. */
export const campFeedbackApi = {
  load: (token) => send('GET', `/camp-feedback/${encodeURIComponent(token)}`),
  submit: (token, body) => send('POST', `/camp-feedback/${encodeURIComponent(token)}`, body),
};

export const campExecuteApi = {
  refreshConsents: (token) => send('GET', linkPath(token, 'consents')),
  requestConsent: (token, body) => send('POST', linkPath(token, 'consents'), body),
  resendConsent: (token, id) => send('POST', linkPath(token, 'consents', id, 'resend')),
  verifyConsent: (token, id, code) => send('POST', linkPath(token, 'consents', id, 'verify'), { code }),
  paperConsent: (token, id, reason) => send('POST', linkPath(token, 'consents', id, 'paper'), { reason }),
  addPatient: (token, body) => send('POST', linkPath(token, 'patients'), body),
  savePatientTests: (token, id, values) => send('PUT', linkPath(token, 'patients', id, 'tests'), { values }),
  uploadPatientReport(token, id, file) {
    const form = new FormData();
    form.append('report', file);
    return request(apiUrl(linkPath(token, 'patients', id, 'report')), { method: 'POST', credentials: 'omit', body: form }).then(parseJson);
  },
  removePatientReport: (token, id) => send('DELETE', linkPath(token, 'patients', id, 'report')),
  removePatient: (token, id) => send('DELETE', linkPath(token, 'patients', id)),

  load(token) {
    return request(apiUrl(`/camp-execute/${encodeURIComponent(token)}`), {
      credentials: 'omit',
      cache: 'no-store',
    }).then(parseJson);
  },

  saveDraft(token, body) {
    return request(apiUrl(`/camp-execute/${encodeURIComponent(token)}/draft`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(body || {}),
    }).then(parseJson);
  },

  async uploadDocument(token, { file, docType, latitude, longitude, accuracy, inTime, outTime }) {
    const form = new FormData();
    form.append('documents', file);
    form.append('docType', docType);
    if (latitude != null) form.append('latitude', String(latitude));
    if (longitude != null) form.append('longitude', String(longitude));
    if (accuracy != null) form.append('accuracy', String(accuracy));
    if (inTime) form.append('inTime', String(inTime));
    if (outTime) form.append('outTime', String(outTime));
    return request(apiUrl(`/camp-execute/${encodeURIComponent(token)}/documents`), {
      method: 'POST',
      credentials: 'omit',
      body: form,
    }).then(parseJson);
  },

  deleteDocument(token, fileId) {
    return request(
      apiUrl(`/camp-execute/${encodeURIComponent(token)}/documents/${encodeURIComponent(fileId)}`),
      { method: 'DELETE', credentials: 'omit' },
    ).then(parseJson);
  },

  submit(token, body) {
    return request(apiUrl(`/camp-execute/${encodeURIComponent(token)}/submit`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(body || {}),
    }).then(parseJson);
  },
};
