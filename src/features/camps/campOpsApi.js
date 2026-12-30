import { api, apiFetch, downloadExcel } from '../../shared/api.js';
import { compressImageFiles } from '../../shared/imageCompression.js';

function toQuery(params = {}) {
  const cleaned = Object.fromEntries(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : String(v)])
  );
  const qs = new URLSearchParams(cleaned).toString();
  return qs ? `?${qs}` : '';
}

/**
 * HueDora pages expect axios-style `{ data: body }`.
 * TYLO `api()` already returns the JSON body — wrap it back.
 * Also map TYLO `meta` pagination → HueDora `pagination`.
 */
function asAxios(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { data: body };
  }
  const next = { ...body };
  if (next.meta && !next.pagination) {
    next.pagination = {
      page: next.meta.page,
      limit: next.meta.limit,
      total: next.meta.total,
      pages: next.meta.pages,
      totalPages: next.meta.pages,
    };
  }
  return { data: next };
}

async function get(path, params, options) {
  return asAxios(await api(`${path}${toQuery(params)}`, options));
}

async function post(path, body) {
  return asAxios(await api(path, { method: 'POST', body: body ?? {} }));
}

async function put(path, body) {
  return asAxios(await api(path, { method: 'PUT', body: body ?? {} }));
}

async function patch(path, body) {
  return asAxios(await api(path, { method: 'PATCH', body: body ?? {} }));
}

async function del(path, body) {
  const opts = { method: 'DELETE' };
  if (body !== undefined) opts.body = body;
  return asAxios(await api(path, opts));
}

async function postForm(path, formData) {
  return asAxios(await api(path, { method: 'POST', body: formData }));
}

/**
 * Prefer browser → R2 direct PUT (presign + confirm). Falls back to multipart proxy
 * when R2 is disabled or the browser cannot PUT to R2 (CORS / network).
 */
async function uploadExecutionDocumentsDirect(id, files, docType, docNote = '') {
  const fileList = Array.from(files || []);
  const presignBody = await api(`${BASE}/camps/${id}/execution-documents/presign`, {
    method: 'POST',
    body: {
      docType,
      files: fileList.map((file) => ({
        name: file.name,
        contentType: file.type || 'application/octet-stream',
        size: file.size,
      })),
    },
  });
  const mode = presignBody?.data?.mode || presignBody?.mode;
  const items = presignBody?.data?.items || presignBody?.items;
  if (mode !== 'direct' || !Array.isArray(items) || !items.length) {
    const err = new Error('Direct upload unavailable');
    err.code = 'DIRECT_UPLOAD_UNAVAILABLE';
    throw err;
  }

  const confirmed = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const file = fileList[i];
    const putRes = await fetch(item.uploadUrl, {
      method: 'PUT',
      headers: {
        ...(item.headers || {}),
        'Content-Type': item.contentType || file.type || 'application/octet-stream',
      },
      body: file,
    });
    if (!putRes.ok) {
      const err = new Error(
        `Cloud upload failed for “${file.name}” (${putRes.status}). Falling back to server upload.`,
      );
      err.code = 'DIRECT_UPLOAD_PUT_FAILED';
      err.status = putRes.status;
      throw err;
    }
    confirmed.push({
      objectKey: item.objectKey,
      originalName: item.originalName || file.name,
      contentType: item.contentType || file.type || 'application/octet-stream',
      size: item.size || file.size,
    });
  }

  return asAxios(
    await api(`${BASE}/camps/${id}/execution-documents/confirm`, {
      method: 'POST',
      body: {
        docType,
        ...(docNote ? { docNote } : {}),
        items: confirmed,
      },
    }),
  );
}

async function uploadExecutionDocumentsMultipart(id, files, docType, docNote = '') {
  const formData = new FormData();
  for (const file of files) formData.append('documents', file);
  formData.append('docType', docType);
  if (docNote) formData.append('docNote', docNote);
  return postForm(`${BASE}/camps/${id}/execution-documents`, formData);
}

async function getBlob(path) {
  const res = await apiFetch(path);
  if (!res.ok) {
    let message = `Download failed (${res.status}). Please try again.`;
    try {
      const json = await res.json();
      if (json?.error?.message || json?.message) {
        message = json.error?.message || json.message;
      }
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.blob();
}

const BASE = '/camp-ops';

export const dashboardApi = {
  stats: (params) => get(`${BASE}/dashboard/stats`, params),
  operations: (params) => get(`${BASE}/dashboard/operations`, params),
  clients: () => get(`${BASE}/dashboard/clients`),
};

/** Camp Monitoring (Sab Theek?) — same-day IST register */
export const monitoringApi = {
  today: (params, options) => get(`${BASE}/monitoring/today`, params, options),
  exportExcel: (params, filename) => downloadExcel(`${BASE}/monitoring/export${toQuery(params)}`, filename),
};

export const campApi = {
  list: (params) => get(`${BASE}/camps`, params),
  get: (id) => get(`${BASE}/camps/${id}`),
  create: (payload) => post(`${BASE}/camps`, payload),
  update: (id, payload) => put(`${BASE}/camps/${id}`, payload),
  submitReview: (id, payload = {}) => post(`${BASE}/camps/${id}/submit-review`, payload),
  approve: (id, payload = {}) => post(`${BASE}/camps/${id}/approve`, payload),
  reject: (id, payload = {}) => post(`${BASE}/camps/${id}/reject`, payload),
  hcwStillComing: (id) => post(`${BASE}/camps/${id}/hcw-backout/still-coming`, {}),
  feedbackCheck: (id, result) => post(`${BASE}/camps/${id}/feedback-check`, { result }),
  /** `result`: 'valid', 'notValid', or '' to remove it. */
  evaluateFeedback: (id, body) => post(`${BASE}/camps/${id}/feedback/evaluation`, body),
  feedback: (id) => get(`${BASE}/camps/${id}/feedback`),
  repairs: () => get(`${BASE}/camps/repairs`),
  feedbackResults: (params) => get(`${BASE}/feedback`, params),
  /** `ids` limits the file to those answers. */
  downloadFeedback: (params, ids) => downloadExcel(`${BASE}/feedback/export${toQuery(params)}`, 'Client_Feedback.xlsx', ids ? { body: { ids } } : {}),
  requestInformation: (id, payload = {}) => post(`${BASE}/camps/${id}/request-information`, payload),
  cancel: (id, payload = {}) => post(`${BASE}/camps/${id}/cancel`, payload),
  close: (id, payload = {}) => post(`${BASE}/camps/${id}/close`, payload),
  execute: (id, payload = {}) => post(`${BASE}/camps/${id}/execute`, payload),
  confirmPayment: (id, payload = {}) => post(`${BASE}/camps/${id}/confirm-payment`, payload),
  holdPayment: (id, payload = {}) => post(`${BASE}/camps/${id}/hold`, payload),
  releaseHold: (id, payload = {}) => post(`${BASE}/camps/${id}/release-hold`, payload),
  delete: (id, payload = {}) => del(`${BASE}/camps/${id}`, payload),
  restore: (id, payload = {}) => post(`${BASE}/camps/${id}/restore`, payload),
  restoreBatch: (payload = {}) => post(`${BASE}/camps/restore-batch`, payload),
  rollbackRestoreBatch: (batchId, payload = {}) =>
    post(`${BASE}/camps/restore-batch/${encodeURIComponent(batchId)}/rollback`, payload),
  recoveryInventory: (params = {}) => get(`${BASE}/camps/recovery/inventory`, params),
  recoveryInventoryCsvUrl: () => `${BASE}/camps/recovery/inventory?format=csv`,
  rehydrateHistorical: (payload = {}) => post(`${BASE}/camps/recovery/rehydrate`, payload),
  bulkAction: (payload) => post(`${BASE}/camps/bulk-action`, payload),
  bulkSaveConfirmedFinancial: (payload = {}) => post(`${BASE}/camps/bulk-save-confirmed-financial`, payload),
  uploadExecutionDocuments: async (id, rawFiles, docType, docNote = '') => {
    // 1 MB image rule before presign: the presign declares each file's size.
    const files = await compressImageFiles(rawFiles);
    try {
      return await uploadExecutionDocumentsDirect(id, files, docType, docNote);
    } catch (err) {
      const code = err?.code || '';
      const fallback =
        code === 'DIRECT_UPLOAD_UNAVAILABLE'
        || code === 'DIRECT_UPLOAD_PUT_FAILED'
        || /direct upload|cors|failed to fetch|network/i.test(String(err?.message || ''));
      if (!fallback) throw err;
      return uploadExecutionDocumentsMultipart(id, files, docType, docNote);
    }
  },
  deleteExecutionDocument: (id, fileId) =>
    del(`${BASE}/camps/${id}/execution-documents/${encodeURIComponent(fileId)}`),
  mintExecutionLink: (id) => post(`${BASE}/camps/${id}/execution-link`),
  reopenActivityForm: (id, reason) => post(`${BASE}/camps/${id}/execution-form/reopen`, { reason }),
  getExecutionLink: (id) => get(`${BASE}/camps/${id}/execution-link`),
  consentSummary: (id) => get(`${BASE}/camps/${id}/consent-summary`),
  stopYearlyConsent: (id) => post(`${BASE}/camps/${id}/yearly-consent/stop`),
  doctorConsents: () => get(`${BASE}/doctor-consents`),
  /** `ids` limits the file to those consents. */
  downloadDoctorConsents: (ids) => downloadExcel(`${BASE}/doctor-consents/export`, 'Doctor_Consents.xlsx', ids ? { body: { ids } } : {}),
  campPatients: (id) => get(`${BASE}/camps/${id}/patients`),
  downloadCampPatients: (id, campId = '') => downloadExcel(
    `${BASE}/camps/${id}/patients/export`,
    `Patients_${String(campId || 'Camp').replace(/[^\w.-]+/g, '_')}.xlsx`,
  ),
  consumableOptions: () => get(`${BASE}/consumables/options`),
  consumablesForCamp: (clientId, params = {}) => get(`${BASE}/consumables/for-camp`, {
    ...(clientId ? { clientId } : {}),
    ...params,
  }),
  submitToFinance: (id, payload) => post(`${BASE}/camps/${id}/submit-to-finance`, payload),
  downloadFinanceExport: (id, campId = 'camp') => downloadExcel(
    `${BASE}/camps/${id}/finance-export`,
    `Camp_Finance_${String(campId).replace(/[^\w.-]+/g, '_')}.xlsx`,
  ),
  downloadListExport: (path, filename) => downloadExcel(
    path,
    filename || 'Camps_Export.xlsx',
  ),
  downloadExportSample: async () => ({ data: await getBlob(`${BASE}/camps/export/sample`) }),
};

export const exportApi = {
  fields: () => get(`${BASE}/camps/export/fields`),
  templates: () => get(`${BASE}/camps/export/templates`),
  saveTemplate: (payload) => post(`${BASE}/camps/export/templates`, payload),
  deleteTemplate: (id, payload = {}) => del(`${BASE}/camps/export/templates/${id}`, payload),
  download: async (payload) => {
    const res = await apiFetch(`${BASE}/camps/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let message = `Download failed (${res.status})`;
      try {
        const json = await res.json();
        if (json?.error?.message) message = json.error.message;
      } catch {
        /* ignore */
      }
      throw new Error(message);
    }
    const blob = await res.blob();
    const filename = payload?.format === 'csv' ? 'Camps_Export.csv' : 'Camps_Export.xlsx';
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

export const clientApi = {
  list: (params) => get(`${BASE}/clients`, params),
  get: (id) => get(`${BASE}/clients/${id}`),
  create: (payload) => post(`${BASE}/clients`, payload),
  update: (id, payload) => put(`${BASE}/clients/${id}`, payload),
  remove: (id, payload = {}) => del(`${BASE}/clients/${id}`, payload),
  uploadPortalBrandImage: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return postForm(`${BASE}/clients/${id}/portal-brand-image`, formData);
  },
  deletePortalBrandImage: (id) => del(`${BASE}/clients/${id}/portal-brand-image`),
  /** Fix old records: preview (changes nothing), then apply; joinClientIds joins copies of the same client. */
  fixOldRecordsPreview: (id) => get(`${BASE}/clients/${id}/fix-old-records`),
  fixOldRecords: (id, payload = {}) => post(`${BASE}/clients/${id}/fix-old-records`, payload),
};

export const clientMasterApi = {
  list: (params) => get(`${BASE}/client-masters`, params),
  listByClient: (clientId, params) => get(`${BASE}/client-masters/by-client/${clientId}`, params),
  listDivisionsByClient: (clientId, params) => get(
    `${BASE}/client-masters/by-client/${clientId}/divisions`,
    params,
  ),
  listOpsBoardFilters: () => get(`${BASE}/client-masters/ops-board-filters`),
  get: (id) => get(`${BASE}/client-masters/${id}`),
  downloadPatients: (id, params, filename) => downloadExcel(`${BASE}/client-masters/${id}/patients/export${toQuery(params)}`, filename),
  misSchedules: (id) => get(`${BASE}/client-masters/${id}/mis-schedules`),
  create: (payload) => post(`${BASE}/client-masters`, payload),
  update: (id, payload) => put(`${BASE}/client-masters/${id}`, payload),
  remove: (id, payload = {}) => del(`${BASE}/client-masters/${id}`, payload),
  uploadCampTermsFiles: (id, files) => {
    const formData = new FormData();
    (Array.isArray(files) ? files : [files]).filter(Boolean).forEach((file) => {
      formData.append('files', file);
    });
    return postForm(`${BASE}/client-masters/${id}/camp-terms-files`, formData);
  },
  uploadPortalBrandImage: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return postForm(`${BASE}/client-masters/${id}/portal-brand-image`, formData);
  },
  deletePortalBrandImage: (id) => del(`${BASE}/client-masters/${id}/portal-brand-image`),
  mintRequestFormLink: (id, { replace = false } = {}) =>
    post(`${BASE}/client-masters/${id}/request-form-link`, replace ? { replace: true } : {}),
  getClientOneAccess: (id) => get(`${BASE}/client-masters/${id}/client-one-access`),
  mintClientOneAccess: (id, { rotate = false, pin } = {}) => {
    const body = {};
    if (rotate) body.rotate = true;
    if (pin) body.pin = pin;
    return post(`${BASE}/client-masters/${id}/client-one-access`, body);
  },
  updateClientOneAccess: (id, body) => patch(`${BASE}/client-masters/${id}/client-one-access`, body),
  revokeClientOneAccess: (id) => del(`${BASE}/client-masters/${id}/client-one-access`),
  previewClientOne: (id) => post(`${BASE}/client-masters/${id}/client-one-preview`, {}),
  downloadCampTermsFile: async (id, fileId) => ({
    data: await getBlob(
      `${BASE}/client-masters/${id}/camp-terms-files/${encodeURIComponent(fileId)}`
    ),
  }),
  deleteCampTermsFile: (id, fileId) =>
    del(`${BASE}/client-masters/${id}/camp-terms-files/${encodeURIComponent(fileId)}`),
  uploadPoFiles: (id, files, poId) => {
    const formData = new FormData();
    (Array.isArray(files) ? files : [files]).filter(Boolean).forEach((file) => {
      formData.append('files', file);
    });
    const suffix = poId ? `/po-file/${encodeURIComponent(poId)}` : '/po-file';
    return postForm(`${BASE}/client-masters/${id}${suffix}`, formData);
  },
  // Legacy PO file helpers (older records)
  uploadPoFile: (id, file, poId) => {
    const formData = new FormData();
    formData.append('poFile', file);
    const suffix = poId ? `/po-file/${encodeURIComponent(poId)}` : '/po-file';
    return postForm(`${BASE}/client-masters/${id}${suffix}`, formData);
  },
  downloadPoFile: async (id, poId) => ({
    data: await getBlob(
      `${BASE}/client-masters/${id}${poId ? `/po-file/${encodeURIComponent(poId)}` : '/po-file'}`
    ),
  }),
  downloadPoFileById: async (id, poId, fileId) => ({
    data: await getBlob(
      `${BASE}/client-masters/${id}/po-file/${encodeURIComponent(poId)}/${encodeURIComponent(fileId)}`
    ),
  }),
  deletePoFile: (id, poId) =>
    del(`${BASE}/client-masters/${id}${poId ? `/po-file/${encodeURIComponent(poId)}` : '/po-file'}`),
  deletePoFileById: (id, poId, fileId) =>
    del(
      `${BASE}/client-masters/${id}/po-file/${encodeURIComponent(poId)}/${encodeURIComponent(fileId)}`
    ),
};

export const importApi = {
  fields: () => get(`${BASE}/import/fields`),
  downloadSample: async () => ({ data: await getBlob(`${BASE}/import/sample`) }),
  parse: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return postForm(`${BASE}/import/parse`, formData);
  },
  preview: (payload) => post(`${BASE}/import/preview`, payload),
  confirm: (payload) => post(`${BASE}/import/confirm`, payload),
  templates: () => get(`${BASE}/import/templates`),
  saveTemplate: (payload) => post(`${BASE}/import/templates`, payload),
  deleteTemplate: (id) => del(`${BASE}/import/templates/${id}`),
};

export const communicationsApi = {
  emailStatus: () => get(`${BASE}/communications/email/status`),
  getEmailConfig: () => get(`${BASE}/communications/email/config`),
  updateEmailConfig: (payload) => put(`${BASE}/communications/email/config`, payload),
  listEmailMessages: (params) => get(`${BASE}/communications/email/messages`, params),
  getEmailMessage: (id) => get(`${BASE}/communications/email/messages/${id}`),
  syncEmailMailbox: (payload) => post(`${BASE}/communications/email/sync`, payload || {}),
  extractEmailMessage: (id, payload) => post(`${BASE}/communications/email/messages/${id}/extract`, payload || {}),
  saveEmailPreview: (id, payload) => put(`${BASE}/communications/email/messages/${id}/preview`, payload),
  processEmailMessage: (id, payload) => post(`${BASE}/communications/email/messages/${id}/process`, payload || {}),
  archiveEmailMessage: (id) => post(`${BASE}/communications/email/messages/${id}/archive`),
  restoreEmailMessage: (id) => post(`${BASE}/communications/email/messages/${id}/restore`),
  extractManualPaste: (payload) => post(`${BASE}/communications/paste/extract`, payload),
  processManualPaste: (payload) => post(`${BASE}/communications/paste/process`, payload),
  extractEvents: (payload) => post(`${BASE}/communications/event-extractor/extract`, payload),
  parsePasteFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return postForm(`${BASE}/communications/paste/parse-file`, formData);
  },
  extractPasteFile: (file, payload = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (payload.clientName) formData.append('clientName', payload.clientName);
    if (payload.campaignType) formData.append('campaignType', payload.campaignType);
    if (payload.campaignName) formData.append('campaignName', payload.campaignName);
    if (payload.mapping) formData.append('mapping', JSON.stringify(payload.mapping));
    return postForm(`${BASE}/communications/paste/extract-file`, formData);
  },
  extractPasteRows: (payload) => post(`${BASE}/communications/paste/extract-rows`, payload),
};

export const userApi = {
  list: (params) => get(`${BASE}/users`, params),
  get: (id) => get(`${BASE}/users/${id}`),
  create: (payload) => post(`${BASE}/users`, payload),
  update: (id, payload) => put(`${BASE}/users/${id}`, payload),
  approve: (id, payload = {}) => post(`${BASE}/users/${id}/approve`, payload),
  reject: (id) => post(`${BASE}/users/${id}/reject`),
  activate: (id) => post(`${BASE}/users/${id}/activate`),
  deactivate: (id) => post(`${BASE}/users/${id}/deactivate`),
  roles: () => get(`${BASE}/users/roles`),
};

export { downloadExcel };
