import { apiFetch } from "../../../shared/api.js";
import { mockZenAdapter } from "./mockZenAdapter.js";

/**
 * How many earlier turns go to the server with each prompt. Ten (five exchanges) lets Zen follow a
 * longer conversation; each is cut so a long chat never passes the server's size limit.
 */
export const ZEN_HISTORY_TURNS = 10;
const ZEN_HISTORY_TURN_CHARS = 900;

/** If the server sends nothing for this long, give up rather than leave the user waiting. */
export const ZEN_CLIENT_STALL_MS = 30000;

/** Built-in help questions answered locally: instant, and no AI credits spent. */
const LOCAL_HELP_RE =
  /^(explain keyboard (&|and) voice controls|help|shortcuts?|keyboard shortcuts?)[?.!]*$/i;

export function isLocalHelpQuestion(message) {
  return LOCAL_HELP_RE.test(String(message || "").trim());
}

const FRIENDLY_ERRORS = {
  AI_RATE_LIMITED:
    "You are sending messages too quickly. Wait a minute and try again.",
  AI_TIMEOUT: "Zen took too long to answer. Please try again.",
  ZEN_TOO_LONG: "This conversation is too long for Zen. Start a new chat.",
};
const GENERIC_ERROR = "Zen could not respond right now. Please try again.";

function zenError(code, fallbackMessage) {
  const err = new Error(
    FRIENDLY_ERRORS[code] || fallbackMessage || GENERIC_ERROR,
  );
  err.code = code || "ZEN_ERROR";
  return err;
}

async function readJsonSafe(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Build the server payload: recent completed turns plus the new prompt.
 * @param {string} message
 * @param {{role: string, text: string}[]} history
 */
export function buildZenMessages(message, history = []) {
  const prior = (Array.isArray(history) ? history : [])
    .filter(
      (m) =>
        (m?.role === "user" || m?.role === "assistant") &&
        String(m.text || "").trim(),
    )
    .slice(-ZEN_HISTORY_TURNS)
    .map((m) => ({
      role: m.role,
      content: String(m.text).trim().slice(0, ZEN_HISTORY_TURN_CHARS),
    }));
  // The server requires the conversation to end with the user's turn
  while (prior.length && prior[prior.length - 1].role === "user") prior.pop();
  return [...prior, { role: "user", content: String(message) }];
}

/**
 * Talks to POST /api/v1/zen/chat (NDJSON stream). When the server has no AI configured
 * (503 AI_NOT_CONFIGURED) or predates the endpoint (404), it falls back to the built-in
 * preview guidance and remembers that for the rest of the session.
 */
export function createApiZenAdapter({
  fetchImpl = apiFetch,
  fallback = mockZenAdapter,
  stallMs = ZEN_CLIENT_STALL_MS,
  localHelp = true,
} = {}) {
  let mode = "unknown"; // 'unknown' | 'live' | 'preview'
  let voiceInput = true;
  let statusLoaded = false;

  async function getStatus({ signal } = {}) {
    if (statusLoaded) return { mode, voiceInput };
    try {
      const res = await fetchImpl("/zen/status", { signal });
      if (res.status === 404) {
        mode = "preview";
        statusLoaded = true;
      } else if (res.ok) {
        const json = await readJsonSafe(res);
        mode = json?.data?.enabled ? "live" : "preview";
        voiceInput = json?.data?.voiceInput !== false;
        statusLoaded = true;
      }
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      // Network trouble: keep defaults and try again next time
    }
    return { mode, voiceInput };
  }

  /** Camps at a glance for the opening view, or null (no camp access, or an older server). */
  async function getBrief({ signal } = {}) {
    const res = await fetchImpl("/zen/brief", { signal });
    return res.ok ? ((await readJsonSafe(res))?.data ?? null) : null;
  }

  async function sendMessage(message, context, options = {}) {
    const { signal, onChunk, history } = options;
    // A built-in help question needs no server at all (instant, no credits). In preview mode
    // the server is still asked: it answers read-only data lookups (like a client SPOC) itself
    // and replies 503 at once for everything else, which falls back to preview guidance.
    if (localHelp && isLocalHelpQuestion(message)) {
      return fallback.sendMessage(message, context, options);
    }

    // Our own controller so a silent connection can be dropped; the caller's Stop still works
    const controller = new AbortController();
    let stalled = false;
    let stallTimer = null;
    const armStall = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        stalled = true;
        controller.abort();
      }, stallMs);
    };
    const onOuterAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener?.("abort", onOuterAbort, { once: true });
    const stallError = () => zenError("AI_TIMEOUT");
    try {
      return await streamChat();
    } catch (err) {
      if (stalled) throw stallError();
      throw err;
    } finally {
      window.clearTimeout(stallTimer);
      signal?.removeEventListener?.("abort", onOuterAbort);
    }

    async function streamChat() {
      armStall();
      let res;
      try {
        res = await fetchImpl("/zen/chat", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Accept: "application/x-ndjson",
          },
          body: JSON.stringify({
            messages: buildZenMessages(message, history),
            context,
          }),
        });
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        throw zenError(
          "ZEN_NETWORK",
          "Zen could not reach the server. Check your connection and try again.",
        );
      }

      if (!res.ok) {
        const json = await readJsonSafe(res);
        const code = json?.error?.code;
        if (res.status === 404 || code === "AI_NOT_CONFIGURED") {
          mode = "preview";
          return fallback.sendMessage(message, context, options);
        }
        throw zenError(
          code,
          code === "ZEN_GUEST_DENIED" && json?.error?.message
            ? json.error.message
            : res.status === 401
              ? "Your session has expired. Sign in again to use Zen."
              : GENERIC_ERROR,
        );
      }
      const reader = res.body?.getReader?.();
      if (!reader) throw zenError("ZEN_STREAM", GENERIC_ERROR);
      const decoder = new TextDecoder();
      let buffer = "";
      let text = "";
      let done = null;

      const handleLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let evt;
        try {
          evt = JSON.parse(trimmed);
        } catch {
          return;
        }
        if (evt.type === "delta" && typeof evt.text === "string") {
          text += evt.text;
          onChunk?.(text);
        } else if (evt.type === "done") {
          done = evt;
        } else if (evt.type === "error") {
          throw zenError(evt.code, evt.message || GENERIC_ERROR);
        }
      };

      for (;;) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        armStall();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        lines.forEach(handleLine);
      }
      handleLine(buffer);

      if (!done) {
        if (!text) throw zenError("ZEN_STREAM", GENERIC_ERROR);
        throw zenError(
          "ZEN_STREAM",
          "Zen’s answer was cut off. Please try again.",
        );
      }
      // A data answer comes from the server alone, so it says nothing about whether AI is on
      if (done.source !== "data") mode = "live";
      return {
        id: done.id,
        text: done.text || text,
        card: done.card || null,
        // An answer built from several lookups can carry a card for each
        ...(Array.isArray(done.cards) ? { cards: done.cards } : {}),
        createdAt: done.createdAt || new Date().toISOString(),
      };
    }
  }

  return {
    getStatus,
    getBrief,
    sendMessage,
    /** @internal for tests */
    get mode() {
      return mode;
    },
  };
}

export const apiZenAdapter = createApiZenAdapter();
