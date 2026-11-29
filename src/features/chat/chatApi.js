import { api } from '../../shared/api.js';

const BASE = '/chat';

export const chatApi = {
  directory: (params) => api(`${BASE}/directory`, { params }),
  unreadCount: () => api(`${BASE}/unread-count`),
  conversations: () => api(`${BASE}/conversations`),
  startDm: (peerUserId) => api(`${BASE}/conversations`, { method: 'POST', body: { peerUserId } }),
  messages: (conversationId, params) =>
    api(`${BASE}/conversations/${conversationId}/messages`, { params }),
  send: (conversationId, body) =>
    api(`${BASE}/conversations/${conversationId}/messages`, { method: 'POST', body }),
  edit: (conversationId, messageId, body) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}`, {
      method: 'PATCH',
      body: { body },
    }),
  remove: (conversationId, messageId, deletionReason) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}`, {
      method: 'DELETE',
      body: { deletionReason: String(deletionReason || '').trim() },
    }),
  react: (conversationId, messageId, emoji) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}/reactions`, {
      method: 'POST',
      body: { emoji },
    }),
  unreact: (conversationId, messageId, emoji) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}/reactions`, {
      method: 'DELETE',
      body: { emoji },
    }),
  pin: (conversationId, messageId) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}/pin`, { method: 'POST' }),
  unpin: (conversationId, messageId) =>
    api(`${BASE}/conversations/${conversationId}/messages/${messageId}/pin`, { method: 'DELETE' }),
  typing: (conversationId) =>
    api(`${BASE}/conversations/${conversationId}/typing`, { method: 'POST' }),
  read: (conversationId) =>
    api(`${BASE}/conversations/${conversationId}/read`, { method: 'POST' }),
  upload: async (conversationId, files) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    return api(`${BASE}/conversations/${conversationId}/attachments`, {
      method: 'POST',
      body: form,
    });
  },
};

export const CHAT_REACTIONS = ['👍', '❤️', '✅', '👀', '🎉'];
