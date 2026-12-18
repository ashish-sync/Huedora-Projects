import { apiZenAdapter } from '../adapters/apiZenAdapter.js';

/**
 * Default: the server-backed adapter, which streams live AI answers from /api/v1/zen/chat
 * and falls back to built-in preview guidance when the server has no AI configured.
 * @type {import('../types/zenTypes.js').ZenServiceAdapter}
 */
let activeAdapter = apiZenAdapter;

/**
 * Swap the active Zen service adapter (useful for testing).
 * @param {import('../types/zenTypes.js').ZenServiceAdapter} adapter
 */
export function setZenServiceAdapter(adapter) {
  if (!adapter || typeof adapter.sendMessage !== 'function') {
    throw new TypeError('Zen service adapter must implement sendMessage(message, context, options)');
  }
  activeAdapter = adapter;
}

/** Reset back to the default server-backed adapter. */
export function resetZenServiceAdapter() {
  activeAdapter = apiZenAdapter;
}

export function getZenServiceAdapter() {
  return activeAdapter;
}

/**
 * Send a prompt to the active Zen adapter.
 * @param {string} message
 * @param {import('../types/zenTypes.js').ZenContext} context
 * @param {import('../types/zenTypes.js').ZenSendOptions} [options]
 */
export function sendZenMessage(message, context, options) {
  return activeAdapter.sendMessage(message, context, options);
}
