/**
 * Shared Zen runtime constants, route-context mapping, and JSDoc type contracts
 * matching `./zenTypes.d.ts`.
 */

export const ZEN_MAX_CHARS = 2000;

export const ZEN_ROLES = Object.freeze({
  USER: 'user',
  ASSISTANT: 'assistant',
});

export const VOICE_STATES = Object.freeze({
  IDLE: 'idle',
  LISTENING: 'listening',
  PROCESSING: 'processing',
  ERROR: 'error',
});

export const AUDIO_STATES = Object.freeze({
  IDLE: 'idle',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ERROR: 'error',
});

export const DEFAULT_ZEN_SHORTCUT = Object.freeze({
  key: 'z',
  altKey: true,
  ctrlKey: false,
  shiftKey: false,
  metaKey: false,
});

/**
 * @typedef {'user' | 'assistant'} ZenRole
 * @typedef {'idle' | 'listening' | 'processing' | 'error'} VoiceState
 * @typedef {'idle' | 'playing' | 'paused' | 'error'} AudioPlaybackState
 * @typedef {{ module: string, pageId: string }} ZenContext
 * @typedef {{ role: ZenRole, text: string }} ZenHistoryItem
 * @typedef {{ signal?: AbortSignal, onChunk?: (partialText: string) => void, history?: ZenHistoryItem[] }} ZenSendOptions
 * @typedef {'unknown' | 'live' | 'preview'} ZenAiMode
 * @typedef {{ id: string, text: string, createdAt: string, suggestions?: string[] }} ZenResponse
 * @typedef {{
 *   id: string,
 *   role: ZenRole,
 *   text: string,
 *   createdAt: string,
 *   streaming?: boolean,
 *   error?: boolean,
 *   suggestions?: string[]
 * }} ZenMessage
 * @typedef {{
 *   sendMessage: (message: string, context: ZenContext, options?: ZenSendOptions) => Promise<ZenResponse>,
 *   getStatus?: (options?: { signal?: AbortSignal }) => Promise<{ mode: ZenAiMode, voiceInput?: boolean }>,
 *   mode?: ZenAiMode
 * }} ZenServiceAdapter
 * @typedef {{
 *   key: string,
 *   altKey?: boolean,
 *   ctrlKey?: boolean,
 *   shiftKey?: boolean,
 *   metaKey?: boolean
 * }} ZenShortcutConfig
 */

/**
 * Route prefix → module name. Current addresses come from shared/moduleRoutes.js (MODULE_PATH);
 * older addresses that still redirect are kept so bookmarked links get the right module too.
 */
const ROUTE_MODULE_MAP = [
  // Current module addresses
  ['/camp-one', 'Camp One'],
  ['/sab-theek', 'Sab Theek'],
  ['/finance-one', 'Finance One'],
  ['/request-one', 'Request One'],
  ['/master-one', 'Master One'],
  ['/asset-one', 'Asset One'],
  ['/movement-one', 'Movement One'],
  ['/document-one', 'Document One'],
  ['/verification-one', 'Verification One'],
  ['/client-one', 'Client One'],
  ['/dashboard', 'Tracking Dashboard'],
  ['/notifications', 'Notifications'],
  ['/audit', 'Activity Log'],
  ['/access-control', 'Roles & Permissions'],
  ['/email-centre', 'Email Centre'],
  ['/whatsapp-centre', 'WhatsApp Centre'],
  ['/break-monitoring', 'Break Monitoring'],
  ['/performance', 'Performance'],
  ['/zen-voice', 'Zen Voice'],
  ['/imports', 'Imports'],
  // Older addresses that redirect to the modules above
  ['/camp-ops', 'Camp One'],
  ['/camps', 'Camp One'],
  ['/finance', 'Finance One'],
  ['/asset-requests', 'Request One'],
  ['/repairs', 'Request One'],
  ['/movements', 'Request One'],
  ['/assets', 'Asset One'],
  ['/logistics', 'Movement One'],
  ['/masters', 'Master One'],
  ['/agreements', 'Document One'],
  ['/verifications', 'Verification One'],
];

/**
 * Derive `{ module, pageId }` from the current React Router pathname.
 * @param {string} [pathname]
 * @returns {ZenContext}
 */
export function extractZenContext(pathname = '/') {
  const clean = String(pathname || '/').trim() || '/';
  if (clean === '/') {
    return { module: 'Home', pageId: 'home' };
  }
  const matched = ROUTE_MODULE_MAP.find(
    ([prefix]) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
  const moduleName = matched ? matched[1] : 'Workspace';
  const pageId = clean
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9/_-]+/g, '-')
    .replace(/\//g, ':') || 'home';
  return {
    module: moduleName,
    pageId,
  };
}
