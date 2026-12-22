import { describe, expect, it, vi } from 'vitest';
import { createGuestZenAdapter } from './GuestZen.jsx';
import { starterPromptsFor } from './components/ZenMessageList.jsx';

function ndjson(lines) {
  return new Response(lines.map((l) => JSON.stringify(l)).join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'application/x-ndjson' },
  });
}

describe('help-only Zen on outside pages', () => {
  it('asks the guest endpoint with the page link as its pass, never cookies', async () => {
    const fetchImpl = vi.fn(async () => ndjson([{ type: 'done', id: 'z1', text: 'Press Submit Request.' }]));
    const adapter = createGuestZenAdapter('request-form', () => 'link-token', fetchImpl);
    const reply = await adapter.sendMessage('help', { module: 'Camp Request Form', pageId: 'request-form', guest: true });
    expect(reply.text).toBe('Press Submit Request.');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toMatch(/\/zen\/guest\/chat$/);
    expect(init.credentials).toBe('omit');
    expect(init.headers['X-Zen-Pass']).toBe('request-form link-token');
    expect(JSON.parse(init.body).context.pageId).toBe('request-form');
  });

  it('shows the server’s message when the link no longer works', async () => {
    const fetchImpl = vi.fn(async () => new Response(
      JSON.stringify({ error: { code: 'ZEN_GUEST_DENIED', message: 'This link is no longer active, so Zen is unavailable here.' } }),
      { status: 401 },
    ));
    const adapter = createGuestZenAdapter('activity-form', () => 'old', fetchImpl);
    await expect(adapter.sendMessage('How do I upload?', { module: 'Activity Form' })).rejects.toThrow(/no longer active/);
  });

  it('offers page questions only, with no staff lookups', () => {
    expect(starterPromptsFor('Activity Form')).toContain('What do I need to submit?');
    expect(starterPromptsFor('Client One Portal').join(' ')).not.toMatch(/keyboard|overdue|payout/i);
  });
});
