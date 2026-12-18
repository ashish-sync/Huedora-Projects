import { apiUrl } from '../../shared/api.js';
import {
  clearClientOneSession,
  getClientOneToken,
  setClientOneSession,
} from './clientOneSession.js';

let activeMode = 'external';

export function setClientOneApiMode(mode = 'external') {
  activeMode = mode === 'preview' ? 'preview' : 'external';
}

export function getClientOneApiMode() {
  return activeMode;
}

async function parseJson(res) {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || json?.message || 'Request failed');
    err.status = res.status;
    err.code = json?.error?.code;
    throw err;
  }
  return json;
}

async function authedFetch(path, options = {}) {
  const token = getClientOneToken(activeMode);
  if (!token) {
    const err = new Error('Sign in required');
    err.status = 401;
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${token}`,
  };
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(apiUrl(path), {
    ...options,
    headers,
    credentials: 'omit',
    cache: 'no-store',
  });
  if (res.status === 401) {
    clearClientOneSession(activeMode);
  }
  return parseJson(res);
}

async function authedBlob(path) {
  const token = getClientOneToken(activeMode);
  if (!token) {
    const err = new Error('Sign in required');
    err.status = 401;
    throw err;
  }
  const res = await fetch(apiUrl(path), {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'omit',
    cache: 'no-store',
  });
  if (res.status === 401) clearClientOneSession(activeMode);
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    const err = new Error(json?.error?.message || 'Download failed');
    err.status = res.status;
    throw err;
  }
  return res.blob();
}

function withRange(base, { from, to } = {}) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const q = params.toString();
  return `${base}${q ? `?${q}` : ''}`;
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const clientOneApi = {
  async login({ identifier = '', pin = '', password = '', accessId = '' } = {}) {
    setClientOneApiMode('external');
    const res = await fetch(apiUrl('/client-one/session'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        identifier: String(identifier || '').trim() || undefined,
        pin: pin || undefined,
        password: password || undefined,
        accessId: accessId || undefined,
      }),
    }).then(parseJson);
    const data = res?.data || {};
    setClientOneSession({
      token: data.token,
      expiresAt: data.expiresAt,
      client: data.client,
      member: data.member || data.client?.member || null,
      features: data.features || data.client?.features,
      mode: 'external',
    }, 'external');
    return data;
  },

  logout() {
    clearClientOneSession(activeMode);
    if (activeMode === 'external') {
      return fetch(apiUrl('/client-one/session/logout'), {
        method: 'POST',
        credentials: 'omit',
      }).catch(() => null);
    }
    return Promise.resolve(null);
  },

  me() {
    return authedFetch('/client-one/me').then((r) => r.data);
  },

  updatePin({ currentPin, pin } = {}) {
    return authedFetch('/client-one/account/pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, pin }),
    }).then((r) => r.data);
  },

  changePassword({ currentPassword, newPassword } = {}) {
    return authedFetch('/client-one/account/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }).then((r) => r.data);
  },

  dashboard({ from, to } = {}) {
    return authedFetch(withRange('/client-one/dashboard', { from, to })).then((r) => r.data);
  },

  async loadAllCamps({ from, to } = {}) {
    const rows = [];
    let page = 1;
    let pages = 1;
    while (page <= pages && page <= 20) {
      const batch = await this.camps({ from, to, page, limit: 2000 });
      const list = batch.data || [];
      rows.push(...list);
      pages = Number(batch.meta?.pages) || 1;
      if (!list.length) break;
      page += 1;
    }
    return rows;
  },

  camps({ from, to, page = 1, limit = 100 } = {}) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return authedFetch(`/client-one/camps?${params}`).then((r) => ({
      data: r.data || [],
      meta: r.meta || {},
    }));
  },

  camp(id) {
    return authedFetch(`/client-one/camps/${encodeURIComponent(id)}`).then((r) => r.data);
  },

  hcw({ from, to } = {}) {
    return authedFetch(withRange('/client-one/hcw', { from, to })).then((r) => r.data || []);
  },

  calendar({ from, to } = {}) {
    return authedFetch(withRange('/client-one/calendar', { from, to })).then((r) => r.data);
  },

  invoices() {
    return authedFetch('/client-one/invoices').then((r) => r.data || []);
  },

  async downloadInvoicePdf(id, fileName) {
    const blob = await authedBlob(`/client-one/invoices/${encodeURIComponent(id)}/pdf?download=1`);
    triggerDownload(blob, fileName || 'invoice.pdf');
  },

  annexures() {
    return authedFetch('/client-one/annexures').then((r) => r.data || []);
  },

  async downloadAnnexure(id, fileName) {
    const blob = await authedBlob(`/client-one/annexures/${encodeURIComponent(id)}/download`);
    triggerDownload(blob, fileName || 'annexure');
  },

  mis({ from, to } = {}) {
    return authedFetch(withRange('/client-one/mis', { from, to })).then((r) => r.data);
  },

  async exportMis({ from, to } = {}) {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const q = params.toString();
    const blob = await authedBlob(`/client-one/mis/export${q ? `?${q}` : ''}`);
    triggerDownload(blob, `client-one-mis-${from || 'from'}-${to || 'to'}.csv`);
  },

  campRequestLink() {
    return authedFetch('/client-one/camp-request-link').then((r) => r.data);
  },

  rotateCampRequestLink() {
    return authedFetch('/client-one/camp-request-link/rotate', { method: 'POST', body: '{}' }).then((r) => r.data);
  },

  purchaseOrders() {
    return authedFetch('/client-one/purchase-orders').then((r) => r.data || []);
  },

  async uploadPurchaseOrders(files, poId = '') {
    const form = new FormData();
    (Array.isArray(files) ? files : [files]).filter(Boolean).forEach((file) => {
      form.append('files', file);
    });
    if (poId) form.append('poId', poId);
    return authedFetch('/client-one/purchase-orders', {
      method: 'POST',
      body: form,
    }).then((r) => r.data || []);
  },

  async downloadPoFile(poId, fileId, fileName) {
    const path = fileId
      ? `/client-one/purchase-orders/${encodeURIComponent(poId)}/files/${encodeURIComponent(fileId)}`
      : `/client-one/purchase-orders/${encodeURIComponent(poId)}/file`;
    const blob = await authedBlob(path);
    triggerDownload(blob, fileName || 'purchase-order');
  },

  deletePoFile(poId, fileId, deletionReason) {
    return authedFetch(
      `/client-one/purchase-orders/${encodeURIComponent(poId)}/files/${encodeURIComponent(fileId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ deletionReason: String(deletionReason || '').trim() }),
      },
    ).then((r) => r.data || []);
  },

  listClientHqs() {
    return authedFetch('/client-one/client-hqs').then((r) => r.data || []);
  },

  getModuleVisibility() {
    return authedFetch('/client-one/module-visibility').then((r) => r.data || {});
  },

  updateModuleVisibility(moduleVisibility) {
    return authedFetch('/client-one/module-visibility', {
      method: 'PATCH',
      body: JSON.stringify({ moduleVisibility: moduleVisibility || {} }),
    }).then((r) => r.data || {});
  },

  listMembers() {
    return authedFetch('/client-one/members').then((r) => r.data || { tree: [], members: [], capabilities: {} });
  },

  createMember(payload) {
    return authedFetch('/client-one/members', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }).then((r) => r.data);
  },

  updateMember(id, payload) {
    return authedFetch(`/client-one/members/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload || {}),
    }).then((r) => r.data);
  },

  rotateMemberPin(id) {
    return authedFetch(`/client-one/members/${encodeURIComponent(id)}/pin/rotate`, {
      method: 'POST',
      body: '{}',
    }).then((r) => r.data);
  },

  importMembers(rows) {
    return authedFetch('/client-one/members/import', {
      method: 'POST',
      body: JSON.stringify({ rows: rows || [] }),
    }).then((r) => r.data || {});
  },

  downloadMemberImportSample() {
    const header = 'fullName,mobile,designation,reportingToMobile,state,city\r\n';
    const sampleRows = [
      'Amit Sharma,9876543210,Zonal,,Maharashtra;Gujarat,Mumbai;Pune;Ahmedabad',
      'Priya Patel,9876543211,Regional,9876543210,Maharashtra,Mumbai;Pune',
      'Rahul Verma,9876543212,Area,9876543211,Maharashtra,Mumbai',
      'Sneha Kulkarni,9876543213,Territory,9876543212,Maharashtra,Mumbai',
    ].join('\r\n');
    const blob = new Blob([header + sampleRows + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, 'client-one-user-base-template.csv');
  },

  geoStates() {
    return authedFetch('/client-one/geo/states').then((r) => r.data || []);
  },

  geoPinLookup(pin) {
    const code = String(pin || '').replace(/\D+/g, '').slice(0, 6);
    return authedFetch(`/client-one/geo/pin/${encodeURIComponent(code)}`).then((r) => r);
  },

  /**
   * Load cities the same way Camp One does (by stateId).
   * Accepts either an array of state names, or `{ stateIds, states }`.
   */
  geoCities(input = []) {
    const params = new URLSearchParams();
    if (Array.isArray(input) || typeof input === 'string') {
      const list = Array.isArray(input) ? input : (input ? [input] : []);
      if (list.length) params.set('states', list.join(','));
    } else {
      const stateIds = Array.isArray(input?.stateIds) ? input.stateIds.filter(Boolean) : [];
      const states = Array.isArray(input?.states) ? input.states.filter(Boolean) : [];
      if (stateIds.length) params.set('stateIds', stateIds.join(','));
      else if (states.length) params.set('states', states.join(','));
    }
    return authedFetch(`/client-one/geo/cities?${params}`).then((r) => r.data || []);
  },

  deviceBookingRequirements() {
    return authedFetch('/client-one/device-booking/requirements').then((r) => r.data || []);
  },

  /** Programme Booking Notice → { bookingNotice, bookingNoticeHours }. */
  deviceBookingNotice() {
    return authedFetch('/client-one/device-booking/booking-notice').then((r) => r.data || {});
  },

  deviceBookingCalendar({ deviceMasterId, fromDate, toDate, campCityId, campDistrictId } = {}) {
    const params = new URLSearchParams();
    if (deviceMasterId) params.set('deviceMasterId', deviceMasterId);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (campCityId) params.set('campCityId', campCityId);
    if (campDistrictId) params.set('campDistrictId', campDistrictId);
    return authedFetch(`/client-one/device-booking/availability/calendar?${params}`).then((r) => r.data);
  },

  deviceBookingCreateHold(payload) {
    return authedFetch('/client-one/device-booking/holds', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }).then((r) => r.data);
  },

  deviceBookingConfirmHold(token, payload) {
    return authedFetch(`/client-one/device-booking/holds/${encodeURIComponent(token)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }).then((r) => r.data);
  },

  deviceBookingReleaseHold(token, reason = '') {
    return authedFetch(`/client-one/device-booking/holds/${encodeURIComponent(token)}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }).then((r) => r.data);
  },

  clinicInsightsToday(params = {}) {
    const qs = new URLSearchParams();
    if (params.city) qs.set('city', params.city);
    if (params.hcw) qs.set('hcw', params.hcw);
    if (params.attendance && params.attendance !== 'all') qs.set('attendance', params.attendance);
    if (params.selfie && params.selfie !== 'all') qs.set('selfie', params.selfie);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return authedFetch(`/client-one/clinic-insights/today${suffix}`).then((r) => r.data || {
      date: '',
      summary: null,
      rows: [],
      scope: { mode: 'programme' },
    });
  },
};
