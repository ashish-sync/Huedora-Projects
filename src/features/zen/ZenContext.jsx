import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import { getZenServiceAdapter, sendZenMessage } from './services/zenService.js';
import {
  DEFAULT_ZEN_SHORTCUT,
  ZEN_MAX_CHARS,
  ZEN_ROLES,
  extractZenContext,
} from './types/zenTypes.js';
import { useZenShortcut } from './hooks/useZenShortcut.js';
import { useZenSpeechRecognition } from './hooks/useZenSpeechRecognition.js';
import { useZenSpeechSynthesis } from './hooks/useZenSpeechSynthesis.js';

const ZenCtx = createContext(null);

/** Keep at most this many bubbles in memory; older ones drop off the top. */
const ZEN_MAX_MESSAGES = 100;

function makeId(prefix = 'zen') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function userIdentityKey(user) {
  if (!user) return '';
  return String(user._id || user.id || user.email || 'authenticated');
}

/**
 * In-memory global session provider for Zen inside AppShell.
 * Keeps conversation alive across route changes and wipes all state reactively on logout.
 */
export function ZenProvider({
  children,
  user,
  shortcut = DEFAULT_ZEN_SHORTCUT,
  adapter = null,
  context = null,
  /** Offer Tylo One's own voices (Aditi, Arjun) for read-aloud. Only the signed-in app sets this. */
  serverVoices = false,
}) {
  const drawerId = useId();
  const { pathname } = useLocation();
  // Outside pages (forms, Client One) pass their own context, so link tokens in the URL never leave as page ids
  const routeContext = useMemo(() => context || extractZenContext(pathname), [context, pathname]);

  const [isOpen, setIsOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  /** 'unknown' until checked, then 'live' (server AI) or 'preview' (built-in guidance). */
  const [aiMode, setAiMode] = useState('unknown');
  /** Admins can turn dictation off server-side (ZEN_VOICE_INPUT_ENABLED=false). */
  const [voiceInputAllowed, setVoiceInputAllowed] = useState(true);

  const launcherRef = useRef(null);
  const abortRef = useRef(null);
  const prevUserKeyRef = useRef(userIdentityKey(user));
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const activeAdapter = adapter || getZenServiceAdapter();

  // Ask the adapter whether live AI is available the first time Zen opens
  useEffect(() => {
    if (!hasOpened || aiMode !== 'unknown') return undefined;
    if (typeof activeAdapter?.getStatus !== 'function') {
      setAiMode('preview');
      return undefined;
    }
    let cancelled = false;
    Promise.resolve(activeAdapter.getStatus())
      .then((status) => {
        if (cancelled) return;
        if (status?.voiceInput === false) setVoiceInputAllowed(false);
        if (status?.mode && status.mode !== 'unknown') setAiMode(status.mode);
      })
      .catch(() => {
        /* stay 'unknown'; the preview badge remains visible */
      });
    return () => {
      cancelled = true;
    };
  }, [activeAdapter, aiMode, hasOpened]);

  const appendRecognizedText = useCallback((chunk) => {
    const clean = String(chunk || '').trim();
    if (!clean) return;
    setDraft((prev) => {
      const joined = prev ? `${prev.replace(/\s+$/, '')} ${clean}` : clean;
      return joined.slice(0, ZEN_MAX_CHARS);
    });
  }, []);

  const voice = useZenSpeechRecognition({
    onTranscript: appendRecognizedText,
    locale: 'en-IN',
  });
  const audio = useZenSpeechSynthesis({ serverVoices });

  const abortInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const openDrawer = useCallback(() => {
    setHasOpened(true);
    setIsOpen(true);
  }, []);

  // Depend on the hooks' stable functions, not their state objects, so these callbacks
  // aren't recreated on every interim transcript or audio state change.
  const abortVoice = voice.abortListening;
  const stopAudio = audio.stop;

  const closeDrawer = useCallback(() => {
    abortVoice();
    stopAudio();
    setIsOpen(false);
  }, [abortVoice, stopAudio]);

  const toggleDrawer = useCallback(() => {
    if (isOpenRef.current) {
      closeDrawer();
    } else {
      openDrawer();
    }
  }, [closeDrawer, openDrawer]);

  const clearSession = useCallback(() => {
    abortInFlight();
    abortVoice();
    stopAudio();
    setMessages([]);
    setDraft('');
    setIsSending(false);
    setError('');
    setLastFailedPrompt('');
  }, [abortInFlight, abortVoice, stopAudio]);

  /** Finalize an interrupted reply: keep partial text (marked stopped) or drop an empty bubble. */
  const keepPartialReply = useCallback((assistantId) => {
    setMessages((prev) =>
      prev.flatMap((m) => {
        if (m.id !== assistantId) return [m];
        return m.text ? [{ ...m, streaming: false, stopped: true }] : [];
      }),
    );
  }, []);

  const stopGenerating = useCallback(() => {
    abortInFlight();
  }, [abortInFlight]);

  const sendPrompt = useCallback(
    async (explicitText, { reuseExistingUserBubble = false } = {}) => {
      const raw = explicitText != null ? String(explicitText) : draftRef.current;
      const text = raw.trim().slice(0, ZEN_MAX_CHARS);
      // abortRef is set synchronously, so rapid double sends can't slip past this guard
      if (!text || abortRef.current) return false;

      abortVoice();
      stopAudio();

      const controller = new AbortController();
      abortRef.current = controller;

      const assistantId = makeId('zen-a');
      const nowIso = new Date().toISOString();
      // Earlier completed turns, so the assistant can follow the conversation
      const history = messagesRef.current
        .filter((m) => !m.streaming && m.text)
        .map((m) => ({ role: m.role, text: m.text }));

      if (!reuseExistingUserBubble) {
        const userMessage = {
          id: makeId('zen-u'),
          role: ZEN_ROLES.USER,
          text,
          createdAt: nowIso,
        };
        const streamingPlaceholder = {
          id: assistantId,
          role: ZEN_ROLES.ASSISTANT,
          text: '',
          createdAt: nowIso,
          streaming: true,
        };
        setMessages((prev) => [...prev, userMessage, streamingPlaceholder].slice(-ZEN_MAX_MESSAGES));
        if (explicitText == null) {
          setDraft('');
        }
      } else {
        setMessages((prev) =>
          [
            ...prev,
            {
              id: assistantId,
              role: ZEN_ROLES.ASSISTANT,
              text: '',
              createdAt: nowIso,
              streaming: true,
            },
          ].slice(-ZEN_MAX_MESSAGES),
        );
      }

      // Batch streamed chunks: at most one render per animation frame
      let pendingText = null;
      let frameId = null;
      const flushChunk = () => {
        if (frameId != null) {
          window.cancelAnimationFrame?.(frameId);
          frameId = null;
        }
        if (pendingText == null) return;
        const nextText = pendingText;
        pendingText = null;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: nextText } : m)),
        );
      };

      setError('');
      setLastFailedPrompt('');
      setIsSending(true);

      try {
        const sendFn = adapter?.sendMessage
          ? adapter.sendMessage.bind(adapter)
          : sendZenMessage;
        const response = await sendFn(text, routeContext, {
          signal: controller.signal,
          history,
          onChunk: (partialText) => {
            if (controller.signal.aborted) return;
            pendingText = String(partialText || '');
            if (frameId == null) {
              frameId = window.requestAnimationFrame(() => {
                frameId = null;
                flushChunk();
              });
            }
          },
        });

        if (controller.signal.aborted) {
          flushChunk();
          keepPartialReply(assistantId);
          return false;
        }
        pendingText = null;
        flushChunk();

        const modeAfter = (adapter || getZenServiceAdapter())?.mode;
        if (modeAfter === 'live' || modeAfter === 'preview') setAiMode(modeAfter);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: String(response?.text || m.text || ''),
                  cards: response?.cards || (response?.card ? [response.card] : []),
                  createdAt: response?.createdAt || m.createdAt,
                  streaming: false,
                }
              : m,
          ),
        );
        return true;
      } catch (err) {
        const aborted = controller.signal.aborted || err?.name === 'AbortError';
        if (aborted) {
          // Stopped by the user: keep whatever had streamed so far
          flushChunk();
          keepPartialReply(assistantId);
        } else {
          pendingText = null;
          flushChunk();
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        }
        if (!aborted) {
          setError(err?.message || 'Zen could not respond right now. Please try again.');
          setLastFailedPrompt(text);
        }
        return false;
      } finally {
        // Only clear the sending state if no newer request has started since
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsSending(false);
        } else if (!abortRef.current) {
          setIsSending(false);
        }
      }
    },
    [abortVoice, adapter, keepPartialReply, routeContext, stopAudio],
  );

  const loadBrief = useCallback(
    (options) => (typeof activeAdapter?.getBrief === 'function' ? activeAdapter.getBrief(options) : null),
    [activeAdapter],
  );

  const retryLastPrompt = useCallback(() => {
    if (!lastFailedPrompt || isSending) return;
    void sendPrompt(lastFailedPrompt, { reuseExistingUserBubble: true });
  }, [isSending, lastFailedPrompt, sendPrompt]);

  useZenShortcut({
    enabled: Boolean(user),
    shortcut,
    onToggle: toggleDrawer,
  });

  // Reactive logout / account-change cleanup without modifying auth modules
  useEffect(() => {
    const nextKey = userIdentityKey(user);
    const prevKey = prevUserKeyRef.current;
    if (nextKey === prevKey) return;
    prevUserKeyRef.current = nextKey;

    if (!nextKey || (prevKey && prevKey !== nextKey)) {
      abortInFlight();
      abortVoice();
      stopAudio();
      setMessages([]);
      setDraft('');
      setIsSending(false);
      setError('');
      setLastFailedPrompt('');
      setIsOpen(false);
      setHasOpened(false);
    }
  }, [abortInFlight, abortVoice, stopAudio, user]);

  useEffect(() => () => {
    abortInFlight();
  }, [abortInFlight]);

  // First name for a personal greeting ("Local Admin" -> "Local"; email -> its first part)
  const userFirstName = useMemo(() => {
    const raw = String(user?.fullName || user?.name || '').trim() || String(user?.email || '').split('@')[0];
    const first = raw.split(/[\s._-]+/).filter(Boolean)[0] || '';
    return first ? first.charAt(0).toUpperCase() + first.slice(1) : '';
  }, [user?.fullName, user?.name, user?.email]);

  const value = useMemo(
    () => ({
      drawerId,
      launcherRef,
      isOpen,
      hasOpened,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      messages,
      draft,
      setDraft: (val) => setDraft(String(val ?? '').slice(0, ZEN_MAX_CHARS)),
      isSending,
      error,
      clearError: () => setError(''),
      lastFailedPrompt,
      sendPrompt,
      loadBrief,
      retryLastPrompt,
      stopGenerating,
      clearSession,
      routeContext,
      userFirstName,
      aiMode,
      voiceInputAllowed,
      voice,
      audio,
    }),
    [
      aiMode,
      voiceInputAllowed,
      audio,
      clearSession,
      closeDrawer,
      draft,
      drawerId,
      error,
      hasOpened,
      isOpen,
      isSending,
      lastFailedPrompt,
      loadBrief,
      messages,
      openDrawer,
      retryLastPrompt,
      stopGenerating,
      routeContext,
      userFirstName,
      sendPrompt,
      toggleDrawer,
      voice,
    ],
  );

  return <ZenCtx.Provider value={value}>{children}</ZenCtx.Provider>;
}

/** Zen where it is available, else null (pages that can also be shown without it). */
export function useOptionalZen() {
  return useContext(ZenCtx);
}

export function useZen() {
  const ctx = useContext(ZenCtx);
  if (!ctx) {
    throw new Error('useZen must be used inside ZenProvider');
  }
  return ctx;
}
