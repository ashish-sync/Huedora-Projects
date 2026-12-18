import { describe, expect, it, vi } from 'vitest';
import { buildZenMessages, createApiZenAdapter } from './apiZenAdapter.js';

function ndjsonResponse(lines, { split = true } = {}) {
  const encoder = new TextEncoder();
  const body = lines.map((l) => `${JSON.stringify(l)}\n`).join('');
  const stream = new ReadableStream({
    start(controller) {
      if (split) {
        const mid = Math.floor(body.length / 2);
        controller.enqueue(encoder.encode(body.slice(0, mid)));
        controller.enqueue(encoder.encode(body.slice(mid)));
      } else {
        controller.enqueue(encoder.encode(body));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ctx = { module: 'Camp One', pageId: 'camp-ops' };

describe('apiZenAdapter', () => {
  it('builds history ending with the new user turn and drops dangling user turns', () => {
    const msgs = buildZenMessages('next?', [
      { role: 'user', text: 'first' },
      { role: 'assistant', text: 'answer' },
      { role: 'user', text: 'failed retry' },
      { role: 'assistant', text: '' },
    ]);
    expect(msgs).toEqual([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'answer' },
      { role: 'user', content: 'next?' },
    ]);
    const many = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `m${i}` }));
    expect(buildZenMessages('q', many).length).toBeLessThanOrEqual(11);
  });

  it('streams NDJSON deltas through onChunk and returns the done payload', async () => {
    const fetchImpl = vi.fn(async () =>
      ndjsonResponse([
        { type: 'delta', text: 'Open ' },
        { type: 'delta', text: 'Camp One.' },
        { type: 'done', id: 'zen-1', text: 'Open Camp One.', createdAt: '2026-12-18T00:00:00.000Z' },
      ]),
    );
    const adapter = createApiZenAdapter({ fetchImpl });
    const chunks = [];
    const res = await adapter.sendMessage('How?', ctx, {
      onChunk: (t) => chunks.push(t),
      history: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hello' }],
    });
    expect(res).toEqual({ id: 'zen-1', text: 'Open Camp One.', card: null, createdAt: '2026-12-18T00:00:00.000Z' });
    expect(chunks).toEqual(['Open ', 'Open Camp One.']);
    expect(adapter.mode).toBe('live');
    const [path, init] = fetchImpl.mock.calls[0];
    expect(path).toBe('/zen/chat');
    const sent = JSON.parse(init.body);
    expect(sent.context).toEqual(ctx);
    expect(sent.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  });

  it('falls back to preview guidance when the server has no AI configured, and stays in preview', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(503, { error: { code: 'AI_NOT_CONFIGURED', message: 'x' } }),
    );
    const fallback = { sendMessage: vi.fn(async () => ({ id: 'm', text: 'preview', createdAt: 'now' })) };
    const adapter = createApiZenAdapter({ fetchImpl, fallback });
    expect((await adapter.sendMessage('a', ctx)).text).toBe('preview');
    expect(adapter.mode).toBe('preview');
    // Still asks the server (it answers read-only lookups itself), then falls back again
    await adapter.sendMessage('b', ctx);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fallback.sendMessage).toHaveBeenCalledTimes(2);
    expect(adapter.mode).toBe('preview');
  });

  it('returns read-only data cards and keeps preview mode for server-only lookups', async () => {
    const card = { kind: 'client_contacts', query: 'Demo Pharma', items: [{ clientName: 'Demo Pharma', spocName: 'Priya', spocNumber: '9876543210' }], more: 0 };
    const responses = [
      jsonResponse(503, { error: { code: 'AI_NOT_CONFIGURED', message: 'x' } }),
      ndjsonResponse([{ type: 'done', id: 'zen-2', text: 'Here’s the SPOC.', card, source: 'data', createdAt: 'now' }]),
    ];
    const fetchImpl = vi.fn(async () => responses.shift());
    const fallback = { sendMessage: vi.fn(async () => ({ id: 'm', text: 'preview', createdAt: 'now' })) };
    const adapter = createApiZenAdapter({ fetchImpl, fallback });
    await adapter.sendMessage('how do I add a camp?', ctx);
    const res = await adapter.sendMessage('SPOC number for Demo Pharma', ctx);
    expect(res.card).toEqual(card);
    expect(res.text).toBe('Here’s the SPOC.');
    expect(adapter.mode).toBe('preview');
  });

  it('turns server errors into friendly messages', async () => {
    const limited = createApiZenAdapter({
      fetchImpl: async () => jsonResponse(429, { error: { code: 'AI_RATE_LIMITED', message: 'raw' } }),
    });
    await expect(limited.sendMessage('a', ctx)).rejects.toThrow(/too quickly/);

    const midStream = createApiZenAdapter({
      fetchImpl: async () =>
        ndjsonResponse([
          { type: 'delta', text: 'Partial' },
          { type: 'error', code: 'AI_TIMEOUT', message: 'raw' },
        ]),
    });
    await expect(midStream.sendMessage('a', ctx)).rejects.toThrow(/took too long/);

    const cut = createApiZenAdapter({
      fetchImpl: async () => ndjsonResponse([{ type: 'delta', text: 'Partial' }]),
    });
    await expect(cut.sendMessage('a', ctx)).rejects.toThrow(/cut off/);
  });

  it('reports status from /zen/status and passes aborts through', async () => {
    const live = createApiZenAdapter({
      fetchImpl: async () => jsonResponse(200, { data: { enabled: true, mode: 'live', voiceInput: false } }),
    });
    expect(await live.getStatus()).toEqual({ mode: 'live', voiceInput: false });

    const old = createApiZenAdapter({ fetchImpl: async () => jsonResponse(404, {}) });
    expect(await old.getStatus()).toEqual({ mode: 'preview', voiceInput: true });

    const aborting = createApiZenAdapter({
      fetchImpl: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      },
    });
    await expect(aborting.sendMessage('a', ctx)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('answers the built-in help question locally without calling the server', async () => {
    const fetchImpl = vi.fn();
    const fallback = { sendMessage: vi.fn(async () => ({ id: 'h', text: 'help', createdAt: 'now' })) };
    const adapter = createApiZenAdapter({ fetchImpl, fallback });
    await adapter.sendMessage('Explain keyboard & voice controls', ctx);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(fallback.sendMessage).toHaveBeenCalled();
  });

  it('turns a silent connection into a friendly timeout', async () => {
    const adapter = createApiZenAdapter({
      stallMs: 30,
      fetchImpl: (_path, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        }),
    });
    await expect(adapter.sendMessage('How do I add a contact?', ctx)).rejects.toMatchObject({ code: 'AI_TIMEOUT' });
  });
});

describe('answers with several cards', () => {
  it('passes every card on', async () => {
    const cards = [{ kind: 'camps', items: [] }, { kind: 'finance_docs', items: [] }];
    const body = `${JSON.stringify({ type: 'done', id: 'z', text: 'Both.', card: cards[0], cards, createdAt: 'now' })}\n`;
    const adapter = createApiZenAdapter({ fetchImpl: async () => new Response(body, { status: 200 }) });
    const res = await adapter.sendMessage('camps and invoices', {}, {});
    expect(res.cards).toEqual(cards);
  });
});
