/**
 * Context-aware offline mock implementation of `ZenServiceAdapter`.
 * Streams chunks progressively and cancels cleanly via `AbortSignal`.
 */

const MODULE_GUIDANCE = {
  'Camp One':
    'In Camp One, you can track camp requests, HCW/device allocation, day-of execution documents, and stage approvals.',
  'Sab Theek':
    'In Sab Theek / Camp-wise Monitoring, you can review live attendance timing, selfie verification status, and GPS location alignment.',
  'Finance One':
    'In Finance One, you can manage client billing documents, camp payouts, vendor bills, and commercial master rates.',
  'Asset One':
    'In Asset One, you can inspect device inventory, custody history, linked agreements, and audit verifications.',
  'Master One':
    'In Master One, you can maintain client masters, contacts & KYC review queues, products, and geo/PIN masters.',
  'Document One':
    'In Document One, you can prepare, send, track, and verify agreements, MOUs, and training certificates.',
  Home:
    'From Home, you can view live operational health across camps, quick metrics, pipeline stages, and jump to any TYLO ONE module.',
};

function createAbortError() {
  if (typeof DOMException === 'function') {
    return new DOMException('Zen request cancelled', 'AbortError');
  }
  const err = new Error('Zen request cancelled');
  err.name = 'AbortError';
  return err;
}

function buildMockReply(message, context) {
  const q = String(message || '').trim();
  const lower = q.toLowerCase();
  const moduleName = context?.module || 'Workspace';
  const moduleOverview =
    MODULE_GUIDANCE[moduleName] ||
    `You are currently viewing ${moduleName}.`;

  if (/\b(shortcut|hotkey|keyboard|voice|mic|audio|speak|help)\b/.test(lower)) {
    return (
      `Here is what I can help with in ${moduleName}:\n` +
      `• Press Alt + Z anytime (outside text inputs) to toggle Zen.\n` +
      `• Use Enter to send, Shift + Enter for a new line, and Escape to close.\n` +
      `• Tap the microphone for en-IN voice input, or Play on any reply to listen.`
    );
  }

  if (/\b(what can i do|summary|summarize|overview|workflow|guide)\b/.test(lower)) {
    return (
      `${moduleOverview}\n\n` +
      `Active route context: ${moduleName} (${context?.pageId || 'home'}). ` +
      `Ask me about approvals, filters, document checks, or navigation steps here.`
    );
  }

  return (
    `Zen is in preview, so it can't answer specific questions or look up your data yet.\n\n` +
    `${moduleOverview}\n\n` +
    `Try asking "What can I do here?" or "Explain keyboard & voice controls".`
  );
}

function delayWithSignal(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(createAbortError());
    };
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

/** @type {import('../types/zenTypes.js').ZenServiceAdapter} */
export const mockZenAdapter = {
  async getStatus() {
    return { mode: 'preview', voiceInput: true };
  },

  async sendMessage(message, context = { module: 'Home', pageId: 'home' }, options = {}) {
    const { signal, onChunk } = options;
    if (signal?.aborted) {
      throw createAbortError();
    }

    const fullText = buildMockReply(message, context);
    await delayWithSignal(180, signal);

    if (typeof onChunk === 'function') {
      const words = fullText.split(/(\s+)/);
      const step = Math.max(2, Math.ceil(words.length / 8));
      for (let i = step; i < words.length; i += step) {
        if (signal?.aborted) throw createAbortError();
        onChunk(words.slice(0, i).join(''));
        await delayWithSignal(32, signal);
      }
      if (signal?.aborted) throw createAbortError();
      onChunk(fullText);
    }

    return {
      id: `zen-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: fullText,
      createdAt: new Date().toISOString(),
    };
  },
};
