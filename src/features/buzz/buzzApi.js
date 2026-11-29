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
  feed: (params = {}) => api(`${BASE}/feed${toQuery(params)}`),
  create: (body) => api(`${BASE}/posts`, { method: 'POST', body }),
  get: (postId, { view = false } = {}) =>
    api(`${BASE}/posts/${postId}${view ? '?view=1' : ''}`),
  like: (postId) => api(`${BASE}/posts/${postId}/like`, { method: 'POST' }),
  vote: (postId, optionId) =>
    api(`${BASE}/posts/${postId}/vote`, { method: 'POST', body: { optionId } }),
  comments: (postId) => api(`${BASE}/posts/${postId}/comments`),
  comment: (postId, body) =>
    api(`${BASE}/posts/${postId}/comments`, { method: 'POST', body: { body } }),
};
