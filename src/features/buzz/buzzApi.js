import { api } from '../../shared/api.js';

const BASE = '/buzz';

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue;
    qs.set(key, String(value));
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const buzzApi = {
  feed: (params = {}, options) => api(`${BASE}/feed${toQuery(params)}`, options),
  create: (body) => api(`${BASE}/posts`, { method: 'POST', body }),
  update: (postId, body) => api(`${BASE}/posts/${postId}`, { method: 'PATCH', body }),
  remove: (postId, deletionReason) => api(`${BASE}/posts/${postId}`, {
    method: 'DELETE',
    body: { deletionReason: String(deletionReason || '').trim() },
  }),
  get: (postId, { view = false } = {}) =>
    api(`${BASE}/posts/${postId}${view ? '?view=1' : ''}`),
  like: (postId) => api(`${BASE}/posts/${postId}/like`, { method: 'POST' }),
  vote: (postId, choice) => {
    const body =
      choice && typeof choice === 'object' && !Array.isArray(choice)
        ? {
            optionId: choice.optionId,
            optionIds: choice.optionIds,
          }
        : { optionId: choice };
    return api(`${BASE}/posts/${postId}/vote`, { method: 'POST', body });
  },
  comments: (postId) => api(`${BASE}/posts/${postId}/comments`),
  comment: (postId, body) =>
    api(`${BASE}/posts/${postId}/comments`, { method: 'POST', body: { body } }),
  mediaConfig: () => api(`${BASE}/media-config`),
  uploadImages: async (files) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return api(`${BASE}/attachments`, { method: 'POST', body: form });
  },
};
