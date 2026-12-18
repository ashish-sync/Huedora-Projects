import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { ZenProvider } from './ZenContext.jsx';
import ZenLauncherButton from './components/ZenLauncherButton.jsx';
import ZenDrawerHost from './components/ZenDrawerHost.jsx';
import {
  DEFAULT_SPEECH_PITCH,
  DEFAULT_SPEECH_RATE,
  cleanTextForSpeech,
  pickBestSpeechVoice,
  sortSpeechVoices,
  splitTextForSpeech,
  SPEECH_CHUNK_MAX_CHARS,
} from './services/zenSpeechUtils.js';
import { resetZenServiceAdapter, setZenServiceAdapter } from './services/zenService.js';
import { extractZenContext } from './types/zenTypes.js';
import { mockZenAdapter } from './adapters/mockZenAdapter.js';
import { MODULE_PATH } from '../../shared/moduleRoutes.js';

function RouteNavigator() {
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate('/finance')}>
        Go Finance
      </button>
      <input aria-label="Workspace input" defaultValue="" />
      <div contentEditable suppressContentEditableWarning aria-label="Workspace editor">
        Editable
      </div>
    </div>
  );
}

function renderZenApp({
  user = { _id: 'u1', fullName: 'Ashish', email: 'ashish@tylo.com' },
  adapter = null,
  shortcut = undefined,
} = {}) {
  return render(
    <MemoryRouter initialEntries={['/camp-ops']}>
      <ZenProvider user={user} adapter={adapter} shortcut={shortcut}>
        <header>
          <ZenLauncherButton />
        </header>
        <main>
          <Routes>
            <Route path="*" element={<RouteNavigator />} />
          </Routes>
        </main>
        <ZenDrawerHost />
      </ZenProvider>
    </MemoryRouter>,
  );
}

describe('Zen V1 Launcher, Drawer, Voice, Audio & Session Lifecycle', () => {
  let originalRecognition;
  let originalWebkitRecognition;
  let originalSpeechSynthesis;
  let originalUtterance;

  beforeEach(() => {
    originalRecognition = window.SpeechRecognition;
    originalWebkitRecognition = window.webkitSpeechRecognition;
    originalSpeechSynthesis = window.speechSynthesis;
    originalUtterance = window.SpeechSynthesisUtterance;
    window.requestAnimationFrame = (cb) => {
      cb(0);
      return 1;
    };
    window.cancelAnimationFrame = () => {};
    Element.prototype.scrollIntoView = vi.fn();
    // UI tests run against the offline preview adapter (no network)
    setZenServiceAdapter(mockZenAdapter);
    window.localStorage.removeItem('tylo_zen_voice_notice_v1');
    window.localStorage.removeItem('tylo_zen_voice_uri');
    window.localStorage.removeItem('tylo.zen.fabPosition');
  });

  afterEach(() => {
    cleanup();
    resetZenServiceAdapter();
    window.SpeechRecognition = originalRecognition;
    window.webkitSpeechRecognition = originalWebkitRecognition;
    if (originalSpeechSynthesis === undefined) {
      delete window.speechSynthesis;
    } else {
      window.speechSynthesis = originalSpeechSynthesis;
    }
    window.SpeechSynthesisUtterance = originalUtterance;
    vi.restoreAllMocks();
  });

  it('renders Ask Zen launcher with tooltip, lazy-loads drawer on open, and supports Escape + Alt+Z shortcut', async () => {
    renderZenApp();

    const launcher = screen.getByRole('button', { name: 'Ask Zen' });
    expect(launcher.getAttribute('title')).toBe('Ask Zen (Alt + Z). Drag, or Shift + arrow keys, to move me');
    // Lazy drawer not mounted before first open
    expect(screen.queryByRole('dialog')).toBeNull();

    // Alt + Z must NOT fire while focused inside input or contentEditable
    const wsInput = screen.getByLabelText('Workspace input');
    wsInput.focus();
    fireEvent.keyDown(wsInput, { key: 'z', code: 'KeyZ', altKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();

    const wsEditor = screen.getByLabelText('Workspace editor');
    fireEvent.keyDown(wsEditor, { key: 'z', code: 'KeyZ', altKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Blur input -> Alt + Z opens and mounts lazy drawer
    wsInput.blur();
    document.body.focus();
    fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', altKey: true });

    const dialog = await screen.findByRole('dialog', {}, { timeout: 10000 }); // first load of the lazy drawer can be slow on a busy machine
    expect(dialog.classList.contains('is-open')).toBe(true);
    expect(dialog.querySelector('.zen-drawer__context')?.textContent).toBe('Camp One');
    // Preview status is visible in the header and explained in the empty state
    expect(dialog.querySelector('.zen-preview-badge')?.textContent).toBe('Preview');
    expect(screen.getByText(/I’m in preview/)).toBeTruthy();
    // Body flag lets the Messages FAB step aside while Zen is open
    await waitFor(() => expect(document.body.classList.contains('zen-is-open')).toBe(true));

    // Focus moves into the composer once drawer effects mount
    const textarea = screen.getByLabelText('Message Zen');
    await waitFor(() => expect(document.activeElement).toBe(textarea));

    // Escape closes drawer and restores focus to launcher
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(dialog.classList.contains('is-open')).toBe(false));
    expect(document.activeElement).toBe(launcher);
    expect(document.body.classList.contains('zen-is-open')).toBe(false);
  });

  it('handles Enter vs Shift+Enter vs IME composition, preserves memory across navigation, and aborts on New Chat', async () => {
    let capturedAbort = null;
    const adapter = {
      sendMessage: vi.fn((msg, ctx, opts) => {
        capturedAbort = opts.signal;
        if (msg === 'Hang request') {
          return new Promise((_resolve, reject) => {
            opts.signal.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        opts.onChunk?.(`Reply for ${ctx.module}: ${msg}`);
        return Promise.resolve({
          id: 'r1',
          text: `Reply for ${ctx.module}: ${msg}`,
          createdAt: new Date().toISOString(),
        });
      }),
    };

    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');

    // Enforce 2000 char cap
    expect(textarea.getAttribute('maxlength')).toBe('2000');

    // Shift+Enter does not submit
    fireEvent.change(textarea, { target: { value: 'Line 1' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });
    expect(adapter.sendMessage).not.toHaveBeenCalled();

    // IME composition Enter does not submit
    fireEvent.keyDown(textarea, { key: 'Enter', nativeEvent: { isComposing: true }, keyCode: 229 });
    expect(adapter.sendMessage).not.toHaveBeenCalled();

    // Plain Enter sends with Camp One context
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => {
      expect(screen.getByText('Reply for Camp One: Line 1')).toBeTruthy();
    });

    // Navigate to /finance -> conversation persists in memory
    fireEvent.click(screen.getByRole('button', { name: 'Go Finance' }));
    expect(screen.getByText('Finance One')).toBeTruthy();
    expect(screen.getByText('Reply for Camp One: Line 1')).toBeTruthy();

    // In-flight request aborted & messages cleared when clicking New Chat
    fireEvent.change(textarea, { target: { value: 'Hang request' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => expect(capturedAbort).not.toBeNull());
    expect(capturedAbort.aborted).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'New Chat' }));
    expect(capturedAbort.aborted).toBe(true);
    expect(screen.queryByText('Reply for Camp One: Line 1')).toBeNull();
  });

  it('supports SpeechRecognition (en-IN) with live preview and cleans up on drawer close', async () => {
    const mockRec = {
      lang: '',
      interimResults: false,
      continuous: true,
      maxAlternatives: 0,
      start: vi.fn(function () {
        this.onstart?.();
      }),
      stop: vi.fn(),
      abort: vi.fn(function () {
        this.onerror?.({ error: 'aborted' });
        this.onend?.();
      }),
    };
    window.webkitSpeechRecognition = function MockSpeechRec() {
      return mockRec;
    };

    renderZenApp();
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    await screen.findByLabelText('Message Zen');

    // Never starts microphone before user interaction
    expect(mockRec.start).not.toHaveBeenCalled();

    // First use shows the privacy notice; Cancel never starts the mic
    fireEvent.click(screen.getByRole('button', { name: 'Start voice input' }));
    expect(screen.getByText(/Before you use voice input/)).toBeTruthy();
    expect(screen.getByText(/don.t dictate patient details/i)).toBeTruthy();
    expect(mockRec.start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/Before you use voice input/)).toBeNull();
    expect(mockRec.start).not.toHaveBeenCalled();

    // Continue remembers the choice and starts listening
    fireEvent.click(screen.getByRole('button', { name: 'Start voice input' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(window.localStorage.getItem('tylo_zen_voice_notice_v1')).toBe('accepted');
    expect(mockRec.lang).toBe('en-IN');
    expect(mockRec.start).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Listening \(en-IN\)/i)).toBeTruthy();

    // Interim live preview & final transcription
    act(() => {
      mockRec.onresult?.({
        resultIndex: 0,
        results: [
          { isFinal: false, 0: { transcript: 'check camp' } },
        ],
      });
    });
    expect(screen.getByText('“check camp”')).toBeTruthy();

    act(() => {
      mockRec.onresult?.({
        resultIndex: 0,
        results: [
          { isFinal: true, 0: { transcript: 'check camp status' } },
        ],
      });
    });
    expect(screen.getByLabelText('Message Zen').value).toBe('check camp status');

    // Closing drawer aborts recognition cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Close Zen' }));
    expect(mockRec.abort).toHaveBeenCalled();
  });

  it('provides non-overlapping Play, Pause, Resume, Stop speechSynthesis controls and wipes state on logout', async () => {
    const cancelMock = vi.fn();
    const speakMock = vi.fn();
    const pauseMock = vi.fn();
    const resumeMock = vi.fn();
    window.speechSynthesis = {
      speaking: true,
      paused: false,
      cancel: cancelMock,
      speak: speakMock,
      pause: pauseMock,
      resume: resumeMock,
      getVoices: () => [{ lang: 'en-IN', name: 'Indian English' }],
    };
    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      this.lang = '';
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    };

    const adapter = {
      sendMessage: vi.fn().mockResolvedValue({
        id: 'm1',
        text: 'Hello from Zen audio test',
        createdAt: new Date().toISOString(),
      }),
    };

    const { rerender } = renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');

    fireEvent.change(textarea, { target: { value: 'Hi Zen' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Hello from Zen audio test')).toBeTruthy();
    });
    // Must not autoplay
    expect(speakMock).not.toHaveBeenCalled();

    // Play -> cancels previous speech first, then speaks
    cancelMock.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Play response' }));
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(speakMock).toHaveBeenCalledTimes(1);

    // Pause -> Resume -> Stop
    fireEvent.click(screen.getByRole('button', { name: 'Pause audio' }));
    expect(pauseMock).toHaveBeenCalledTimes(1);
    window.speechSynthesis.paused = true;

    fireEvent.click(screen.getByRole('button', { name: 'Resume audio' }));
    expect(resumeMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Stop audio' }));
    expect(cancelMock).toHaveBeenCalledTimes(2);

    // Logout clears state reactively when user becomes null
    rerender(
      <MemoryRouter initialEntries={['/camp-ops']}>
        <ZenProvider user={null} adapter={adapter}>
          <header>
            <ZenLauncherButton />
          </header>
          <ZenDrawerHost />
        </ZenProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cancelMock).toHaveBeenCalledTimes(3);
  });

  it('cleans Markdown/URLs while preserving pauses and ranks natural en-IN voices with English fallback', () => {
    const messy =
      '## Camp Summary\n• Check [Camp One](https://tylo.systems/camps) status\n• Review **bold** `code_id` at https://example.com/a?x=1\n\nAll good!';
    const cleaned = cleanTextForSpeech(messy);
    expect(cleaned).not.toContain('https://');
    expect(cleaned).not.toContain('##');
    expect(cleaned).not.toContain('**');
    expect(cleaned).not.toContain('`');
    expect(cleaned).toContain('Camp Summary.');
    expect(cleaned).toContain('Check Camp One status.');
    expect(cleaned).toContain('All good!');

    const mixedVoices = [
      { name: 'Albert', lang: 'en-US', voiceURI: 'albert', localService: true },
      { name: 'Google US English', lang: 'en-US', voiceURI: 'us', localService: false },
      { name: 'Microsoft Prabhat Online (Natural)', lang: 'en-IN', voiceURI: 'prabhat', localService: false },
      { name: 'Rishi', lang: 'en-IN', voiceURI: 'rishi', localService: true },
      { name: 'Veena', lang: 'en-IN', voiceURI: 'veena', localService: true },
      { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN', voiceURI: 'neerja', localService: false },
      { name: 'Deutsch', lang: 'de-DE', voiceURI: 'de', localService: true },
    ];
    const sorted = sortSpeechVoices(mixedVoices);
    // Female voices first (en-IN before US), then male voices; novelty voices last
    expect(sorted.map((v) => v.name)).toEqual([
      'Microsoft Neerja Online (Natural)',
      'Veena',
      'Google US English',
      'Microsoft Prabhat Online (Natural)',
      'Rishi',
      'Albert',
    ]);
    expect(sorted.some((v) => v.lang === 'de-DE')).toBe(false);

    // Non-Natural macOS tie-break: Veena (en-IN female) wins over Rishi (en-IN male)
    const macVoices = [
      { name: 'Rishi', lang: 'en-IN', voiceURI: 'rishi', localService: true },
      { name: 'Veena', lang: 'en-IN', voiceURI: 'veena', localService: true },
    ];
    expect(pickBestSpeechVoice(macVoices)?.name).toBe('Veena');

    // Browser-specific default en-IN female preference (Edge / Safari iPhone / Google Chrome)
    const crossBrowserVoices = [
      { name: 'Siri Male – English (India)', lang: 'en-IN', voiceURI: 'siri-m', localService: true },
      { name: 'Google English (India) – Female', lang: 'en-IN', voiceURI: 'ggl-f', localService: false },
      { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN', voiceURI: 'neerja', localService: false },
      { name: 'Siri Female – English (India)', lang: 'en-IN', voiceURI: 'siri-f', localService: true },
      { name: 'Veena', lang: 'en-IN', voiceURI: 'veena', localService: true },
    ];

    const edgeUa =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';
    expect(pickBestSpeechVoice(crossBrowserVoices, '', edgeUa)?.name).toBe(
      'Microsoft Neerja Online (Natural)',
    );

    const safariIphoneUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(pickBestSpeechVoice(crossBrowserVoices, '', safariIphoneUa)?.name).toBe(
      'Siri Female – English (India)',
    );

    const chromeUa =
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
    expect(pickBestSpeechVoice(crossBrowserVoices, '', chromeUa)?.name).toBe(
      'Google English (India) – Female',
    );

    // Fallback when no en-IN exists
    const noIndian = pickBestSpeechVoice([
      { name: 'espeak English', lang: 'en', voiceURI: 'espeak', localService: true },
      { name: 'Samantha', lang: 'en-US', voiceURI: 'sam', localService: true },
    ]);
    expect(noIndian?.name).toBe('Samantha');
  });

  it('discovers voices dynamically via voiceschanged, supports Test Voice with rate/pitch, and degrades cleanly when unsupported', async () => {
    const cancelMock = vi.fn();
    const spokenUtterances = [];
    let listeners = [];
    let currentVoices = [];

    window.speechSynthesis = {
      speaking: false,
      paused: false,
      cancel: cancelMock,
      speak: vi.fn((utt) => spokenUtterances.push(utt)),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => currentVoices,
      addEventListener: (evt, fn) => {
        if (evt === 'voiceschanged') listeners.push(fn);
      },
      removeEventListener: (evt, fn) => {
        if (evt === 'voiceschanged') listeners = listeners.filter((f) => f !== fn);
      },
    };
    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      this.lang = '';
      this.voice = null;
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
    };

    renderZenApp();
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    // Voice settings live behind the speaker button in the header
    fireEvent.click(await screen.findByRole('button', { name: 'Voice settings' }));
    const voiceSelect = await screen.findByLabelText('Select Zen voice');

    // Initially empty until voiceschanged fires (Safari / Chrome lazy load behavior)
    currentVoices = [
      { name: 'Google US English', lang: 'en-US', voiceURI: 'us-1', localService: false },
      { name: 'Rishi', lang: 'en-IN', voiceURI: 'rishi-1', localService: true },
    ];
    act(() => {
      listeners.forEach((fn) => fn());
    });

    await waitFor(() => {
      expect(voiceSelect.options.length).toBe(3); // Auto + 2 discovered voices
    });

    // Click Test Voice using Auto (female English first: Google US English over the male Rishi)
    fireEvent.click(screen.getByRole('button', { name: 'Test Voice' }));
    expect(spokenUtterances.length).toBe(1);
    expect(spokenUtterances[0].voice?.name).toBe('Google US English');
    expect(spokenUtterances[0].rate).toBe(DEFAULT_SPEECH_RATE);
    expect(spokenUtterances[0].pitch).toBe(DEFAULT_SPEECH_PITCH);

    // Select US voice explicitly and test again
    fireEvent.change(voiceSelect, { target: { value: 'us-1' } });
    expect(window.localStorage.getItem('tylo_zen_voice_uri')).toBe('us-1');
    fireEvent.click(screen.getByRole('button', { name: 'Stop voice preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Test Voice' }));
    expect(spokenUtterances.length).toBe(2);
    expect(spokenUtterances[1].voice?.voiceURI).toBe('us-1');

    // Unsupported browser gracefully preserves text chat
    cleanup();
    delete window.speechSynthesis;
    renderZenApp();
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Voice settings' }));
    expect(await screen.findByText(/Voice playback is unavailable in this browser/i)).toBeTruthy();
    expect(screen.getByLabelText('Message Zen')).toBeTruthy();
  });

  it('traps Tab focus inside the drawer, holds live-region announcements while streaming, and Stop keeps the partial answer', async () => {
    let capturedSignal = null;
    const adapter = {
      sendMessage: vi.fn((_msg, _ctx, opts) => {
        capturedSignal = opts.signal;
        opts.onChunk?.('Partial answer so far');
        return new Promise((_resolve, reject) => {
          opts.signal.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      }),
    };

    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const dialog = await screen.findByRole('dialog');
    const textarea = screen.getByLabelText('Message Zen');
    await waitFor(() => expect(document.activeElement).toBe(textarea));

    // Focus trap: Tab from the last control wraps to the first, Shift+Tab wraps back
    // New Chat only appears once there is a conversation; the first control is Voice settings
    expect(screen.queryByRole('button', { name: 'New Chat' })).toBeNull();
    const newChat = screen.getByRole('button', { name: 'Voice settings' });
    const lastControl = Array.from(dialog.querySelectorAll('button:not([disabled]), textarea, select')).pop();
    lastControl.focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(newChat);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastControl);
    // Focus that escaped the drawer is pulled back in
    screen.getByLabelText('Workspace input').focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Streaming: log is aria-busy and the Send button becomes Stop
    fireEvent.change(textarea, { target: { value: 'Explain approvals' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    expect(await screen.findByText('Partial answer so far')).toBeTruthy();
    expect(screen.getByRole('log').getAttribute('aria-busy')).toBe('true');
    const stop = screen.getByRole('button', { name: 'Stop generating' });

    fireEvent.click(stop);
    expect(capturedSignal.aborted).toBe(true);
    await waitFor(() => expect(screen.getByText('Stopped')).toBeTruthy());
    expect(screen.getByText('Partial answer so far')).toBeTruthy();
    expect(screen.getByRole('log').getAttribute('aria-busy')).toBe('false');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeTruthy();
  });

  it('splits long replies into sentence chunks and speaks them one after another', () => {
    expect(splitTextForSpeech('Short reply.')).toEqual(['Short reply.']);
    const sentence = 'Open Camp One and review the pending approvals for this week.';
    const long = Array.from({ length: 8 }, () => sentence).join(' ');
    const chunks = splitTextForSpeech(long);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(SPEECH_CHUNK_MAX_CHARS));
    expect(chunks.join(' ')).toBe(long);
    // A single run-on sentence still splits on clauses / words
    const runOn = `${'word '.repeat(90)}end`.trim();
    const runOnChunks = splitTextForSpeech(runOn);
    runOnChunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(SPEECH_CHUNK_MAX_CHARS));
    expect(runOnChunks.join(' ')).toBe(runOn);
  });

  it('chains chunked speech, and hides the mic when dictation is turned off on the server', async () => {
    const spoken = [];
    window.speechSynthesis = {
      speaking: false,
      paused: false,
      cancel: vi.fn(),
      speak: vi.fn((utt) => spoken.push(utt)),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => [{ lang: 'en-IN', name: 'Indian English' }],
    };
    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
    };
    const sentence = 'Open Camp One and review the pending approvals for this week.';
    const longReply = Array.from({ length: 8 }, () => sentence).join(' ');
    const adapter = {
      getStatus: vi.fn(async () => ({ mode: 'live', voiceInput: false })),
      sendMessage: vi.fn(async () => ({ id: 'm1', text: longReply, createdAt: new Date().toISOString() })),
    };

    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Start voice input' })).toBeNull());
    // Live mode: no Preview badge
    expect(document.querySelector('.zen-preview-badge')).toBeNull();

    fireEvent.change(textarea, { target: { value: 'Explain approvals' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: 'Play response' }));

    // Only the first chunk is queued; each onend speaks the next one
    expect(spoken.length).toBe(1);
    const total = splitTextForSpeech(longReply).length;
    for (let i = 1; i < total; i += 1) {
      act(() => spoken[i - 1].onend());
      expect(spoken.length).toBe(i + 1);
    }
    expect(screen.getByRole('button', { name: 'Pause audio' })).toBeTruthy();
    act(() => spoken[total - 1].onend());
    expect(screen.getByRole('button', { name: 'Play response' })).toBeTruthy();
  });

  it('shows an error with Retry that resends the same prompt with history, and ignores double sends', async () => {
    let calls = 0;
    const adapter = {
      sendMessage: vi.fn(async (msg, _ctx, opts) => {
        calls += 1;
        if (calls === 1) throw new Error('Zen is busy right now. Wait a minute and try again.');
        return { id: `r${calls}`, text: `Answer to ${msg}`, createdAt: new Date().toISOString(), history: opts.history };
      }),
    };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');

    fireEvent.change(textarea, { target: { value: 'How do payouts work?' } });
    // Two Enters in the same tick: the in-flight guard allows only one request
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Zen is busy right now/);
    expect(adapter.sendMessage).toHaveBeenCalledTimes(1);
    // The user's bubble stays; no empty assistant bubble is left behind
    expect(screen.getByText('How do payouts work?')).toBeTruthy();
    expect(screen.queryByText('Thinking about your question…')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Answer to How do payouts work?')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(adapter.sendMessage).toHaveBeenCalledTimes(2);
    // Retry reuses the existing user bubble (no duplicate)
    expect(screen.getAllByText('How do payouts work?').length).toBe(1);
    // History sent with the retry includes the earlier user turn
    const retryHistory = adapter.sendMessage.mock.calls[1][2].history;
    expect(retryHistory.map((m) => m.text)).toContain('How do payouts work?');

    // Alt+Z from inside Zen's composer closes Zen
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(textarea, { key: 'z', code: 'KeyZ', altKey: true });
    await waitFor(() => expect(dialog.classList.contains('is-open')).toBe(false));
  });

  it('shows read-only contact cards with call, email and Master One links, and keeps numbers out of history', async () => {
    const card = {
      kind: 'client_contacts',
      query: 'Demo Pharma Ltd',
      items: [{ clientName: 'Demo Pharma Limited', programName: 'Bone Health', spocName: 'Priya Sharma', spocNumber: '+91 98765 43210', spocEmail: 'priya@demo.example' }],
      more: 0,
    };
    const adapter = {
      sendMessage: vi.fn(async () => ({ id: 'd1', text: 'Here’s the SPOC for Demo Pharma Limited.', card, createdAt: new Date().toISOString() })),
    };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    fireEvent.change(textarea, { target: { value: "What's the SPOC Number for Demo Pharma Ltd?" } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    const group = await screen.findByRole('group', { name: 'Client contact details' });
    expect(group.textContent).toMatch(/Demo Pharma Limited/);
    expect(group.textContent).toMatch(/Priya Sharma/);
    expect(screen.getByRole('link', { name: '+91 98765 43210' }).getAttribute('href')).toBe('tel:+919876543210');
    expect(screen.getByRole('link', { name: 'priya@demo.example' }).getAttribute('href')).toBe('mailto:priya@demo.example');
    const open = screen.getByRole('link', { name: /Open in Master One/ });
    expect(open.getAttribute('href')).toMatch(/^\/master-one\?scope=camp&entity=client-masters&search=Demo\+Pharma\+Ltd$/);
    // View only: no buttons that change data inside the card
    expect(group.querySelectorAll('button').length).toBe(0);

    // A follow-up question sends only the text reply as history, never the card contents
    fireEvent.change(textarea, { target: { value: 'thanks' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    await waitFor(() => expect(adapter.sendMessage).toHaveBeenCalledTimes(2));
    const history = JSON.stringify(adapter.sendMessage.mock.calls[1][2].history.map((m) => m.text));
    expect(history).not.toMatch(/98765|priya@/);
  });

  it('shows a read-only asset card with an Asset One link', async () => {
    const card = {
      kind: 'assets',
      query: 'TY-BMD-0012',
      items: [{ id: 'a1', name: 'BMD Scanner', serialNumber: 'TY-BMD-0012', status: 'Repair', assetStatus: 'Under Repairs', custody: 'Individual', custodianName: 'Ravi Kumar', city: 'Pune', assetTag: '' }],
      more: 0,
    };
    const adapter = {
      sendMessage: vi.fn(async () => ({ id: 'a', text: 'BMD Scanner (TY-BMD-0012) is Repair.', card, createdAt: new Date().toISOString() })),
    };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    fireEvent.change(textarea, { target: { value: 'status of asset TY-BMD-0012' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const group = await screen.findByRole('group', { name: 'Asset details' });
    expect(group.textContent).toMatch(/Under Repairs/);
    expect(group.textContent).toMatch(/Ravi Kumar/);
    expect(group.textContent).not.toMatch(/Tag/);
    expect(screen.getByRole('link', { name: /Open in Asset One/ }).getAttribute('href')).toBe('/asset-one/assets/a1');
    expect(group.querySelectorAll('button').length).toBe(0);
  });

  it('shows read-only finance cards linking to the right Finance One page', async () => {
    const card = {
      kind: 'finance_docs',
      query: 'X',
      items: [
        { docType: 'client_invoice', id: 'c1', typeLabel: 'Client invoice', number: 'TYLO/25-26/0012', party: 'Demo Pharma', status: 'Issued', paymentStatus: 'Unpaid', total: '₹1,18,000', paid: '', date: '2026-11-01', dueDate: '2026-12-01' },
        { docType: 'camp_payout', id: 'p1', typeLabel: 'Camp payout', number: 'CAMP-1', party: '', status: 'Not Paid', paymentStatus: 'Payment On Hold', total: '₹2,000', paid: '', date: '', dueDate: '' },
      ],
      more: 0,
    };
    const adapter = { sendMessage: vi.fn(async () => ({ id: 'f', text: 'I found 2 records.', card, createdAt: new Date().toISOString() })) };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    fireEvent.change(textarea, { target: { value: 'status of invoice X' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const group = await screen.findByRole('group', { name: 'Finance details' });
    expect(group.textContent).toMatch(/₹1,18,000/);
    expect(group.textContent).toMatch(/Payment On Hold/);
    const links = screen.getAllByRole('link', { name: /Open in Finance One/ }).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/finance-one/billing/invoice/c1', '/finance-one/payouts']);
    expect(group.querySelectorAll('button').length).toBe(0);
  });

  it('lets people move the Zen button out of the way by dragging or Shift + arrows, and remembers it', async () => {
    const { unmount } = renderZenApp();
    const launcher = screen.getByRole('button', { name: 'Ask Zen' });
    expect(launcher.className).toMatch(/zen-fab--right/);

    // Drag towards the left half and upwards: snaps to the left edge, no drawer opens
    fireEvent.pointerDown(launcher, { button: 0, pointerId: 1, clientX: 1000, clientY: 740 });
    fireEvent.pointerMove(launcher, { pointerId: 1, clientX: 600, clientY: 600 });
    expect(launcher.classList.contains('is-dragging')).toBe(true);
    fireEvent.pointerMove(launcher, { pointerId: 1, clientX: 100, clientY: 640 });
    fireEvent.pointerUp(launcher, { pointerId: 1, clientX: 100, clientY: 640 });
    fireEvent.click(launcher);
    expect(launcher.className).toMatch(/zen-fab--left/);
    expect(launcher.classList.contains('is-dragging')).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    const saved = JSON.parse(window.localStorage.getItem('tylo.zen.fabPosition'));
    expect(saved.side).toBe('left');
    expect(saved.offset).toBeGreaterThan(0);

    // Keyboard: Shift + Right moves it back, Shift + Down lowers it, plain arrows do nothing
    fireEvent.keyDown(launcher, { key: 'ArrowRight', shiftKey: true });
    expect(launcher.className).toMatch(/zen-fab--right/);
    const before = JSON.parse(window.localStorage.getItem('tylo.zen.fabPosition')).offset;
    fireEvent.keyDown(launcher, { key: 'ArrowDown', shiftKey: true });
    expect(JSON.parse(window.localStorage.getItem('tylo.zen.fabPosition')).offset).toBe(Math.max(0, before - 48));
    fireEvent.keyDown(launcher, { key: 'ArrowLeft' });
    expect(launcher.className).toMatch(/zen-fab--right/);

    // Remembered after a reload
    unmount();
    renderZenApp();
    const again = screen.getByRole('button', { name: 'Ask Zen' });
    expect(again.className).toMatch(/zen-fab--right/);
    expect(again.style.getPropertyValue('--zen-fab-offset')).toBe(`${Math.max(0, before - 48)}px`);

    // A plain click (no drag) still opens Zen
    fireEvent.click(again);
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('shows the generic records card, and links only to pages inside the app', async () => {
    const card = {
      kind: 'records',
      label: 'Documents',
      items: [
        { id: 'a1', title: 'AGR-000012', sub: 'Demo Pharma', to: '/document-one/a1', fields: [{ label: 'Status', value: 'Pending signature' }] },
        { id: 'a2', title: 'AGR-000013', to: 'https://evil.example', fields: [] },
        { id: 'a3', title: 'AGR-000014', to: '//evil.example', fields: [] },
      ],
      more: 4,
      link: { to: '/document-one', label: 'Open Document One' },
    };
    const adapter = { sendMessage: vi.fn(async () => ({ id: 'd', text: 'I found 7 documents.', card, createdAt: new Date().toISOString() })) };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    fireEvent.change(textarea, { target: { value: 'Which agreements are pending?' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const group = await screen.findByRole('group', { name: 'Documents' });
    expect(group.textContent).toContain('Pending signature');
    expect(group.textContent).toContain('4 more not shown.');
    const links = [...group.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/document-one/a1', '/document-one']);
    expect(group.querySelector('button')).toBeNull();
  });

  it('shows read-only camp and programme cards with Camp One and Master One links', async () => {
    const cards = [
      { kind: 'camps', query: '26-12-0012', more: 0, items: [{ id: 'c1', campId: '26-12-0012', client: 'Demo Pharma', program: 'Bone Health', date: '2026-12-20', time: '09:00 – 13:00', city: 'Pune', stage: 'Execution', status: 'Planned', hcwName: 'Asha Patil', payout: '' }] },
      { kind: 'client_programs', query: 'Demo Pharma', more: 0, items: [{ id: 'p1', clientName: 'Demo Pharma', programName: 'Bone Health', campName: 'BMD', campType: '', poTotal: '₹5,00,000', poBilled: '₹1,00,000', poBalance: '₹4,00,000' }] },
    ];
    let n = 0;
    const adapter = { sendMessage: vi.fn(async () => ({ id: 'x' + n, text: 'Here you go.', card: cards[n++], createdAt: new Date().toISOString() })) };
    renderZenApp({ adapter });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Zen' }));
    const textarea = await screen.findByLabelText('Message Zen');
    fireEvent.change(textarea, { target: { value: 'status of camp 26-12-0012' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const campGroup = await screen.findByRole('group', { name: 'Camp details' });
    expect(campGroup.textContent).toMatch(/Execution · Planned/);
    expect(screen.getByRole('link', { name: /Open in Camp One/ }).getAttribute('href')).toBe('/camp-one/manage?findCampId=26-12-0012');

    fireEvent.change(textarea, { target: { value: 'programmes of Demo Pharma' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    const progGroup = await screen.findByRole('group', { name: 'Client programmes' });
    expect(progGroup.textContent).toMatch(/Balance₹4,00,000/);
    expect(progGroup.querySelectorAll('button').length).toBe(0);
  });

  it('maps routes to modules and keeps snake_case ids and arithmetic intact in speech', () => {
    expect(extractZenContext('/')).toEqual({ module: 'Home', pageId: 'home' });
    expect(extractZenContext('/camp-ops/abc123/edit')).toEqual({ module: 'Camp One', pageId: 'camp-ops:abc123:edit' });
    expect(extractZenContext('/finance/invoices').module).toBe('Finance One');
    expect(extractZenContext('/movement-one').module).toBe('Movement One');
    expect(extractZenContext('/financeX').module).toBe('Workspace');
    // Current module addresses
    expect(extractZenContext('/camp-one/manage').module).toBe('Camp One');
    expect(extractZenContext('/finance-one/payouts').module).toBe('Finance One');
    expect(extractZenContext('/request-one').module).toBe('Request One');
    expect(extractZenContext('/client-one/hub').module).toBe('Client One');
    // Older addresses follow their redirects
    expect(extractZenContext('/asset-requests').module).toBe('Request One');
    expect(extractZenContext('/logistics/inward').module).toBe('Movement One');
    // Every module in the app menu is recognised (guards against new modules being missed)
    for (const [key, path] of Object.entries(MODULE_PATH)) {
      if (key === 'HOME') continue;
      expect(extractZenContext(path).module, `${key} ${path}`).not.toBe('Workspace');
    }
    expect(extractZenContext('/unknown/page').module).toBe('Workspace');

    expect(cleanTextForSpeech('Check camp_request_id now')).toBe('Check camp_request_id now');
    expect(cleanTextForSpeech('2 * 3 * 4 is 24')).toBe('2 * 3 * 4 is 24');
    expect(cleanTextForSpeech('This is *very* _important_ and **bold**')).toBe('This is very important and bold');
    expect(cleanTextForSpeech('Run `camp_status` first')).toBe('Run camp status first');
  });
});
