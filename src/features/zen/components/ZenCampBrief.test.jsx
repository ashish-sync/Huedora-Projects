// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createApiZenAdapter } from '../adapters/apiZenAdapter.js';
import { createGuestZenAdapter } from '../GuestZen.jsx';
import ZenDataCard from './ZenDataCard.jsx';
import ZenMessageList from './ZenMessageList.jsx';

const BRIEF = {
  asOf: '2026-12-24T05:15:00.000Z',
  tiles: [
    { key: 'today', label: 'Camps today', value: 12, tone: 'plain', ask: 'Show today’s camps live' },
    { key: 'attention', label: 'Need attention', value: 3, tone: 'danger', ask: 'Which camps need attention?' },
  ],
  top: [{ id: '1', title: 'Camp BMD-2, Nagpur', reason: 'No HCW is assigned', tone: 'danger', ask: 'What is the status of camp BMD-2?' }],
};
const welcome = (props) => <ZenMessageList messages={[]} isOpen routeContext={{ module: 'Camp One' }} aiMode="live" {...props} />;

afterEach(cleanup);

describe('camps at a glance', () => {
  it('shows the figures and urgent camps, and each one asks its question', async () => {
    const onQuickPrompt = vi.fn();
    render(welcome({ loadBrief: async () => BRIEF, onQuickPrompt }));
    expect(screen.getByRole('status', { name: 'Checking your camps' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /3\s*Need attention/ }));
    fireEvent.click(screen.getByRole('button', { name: /BMD-2, Nagpur\s*No HCW is assigned/ }));
    expect(onQuickPrompt.mock.calls.flat()).toEqual(['Which camps need attention?', 'What is the status of camp BMD-2?']);
    expect(screen.getByText(/as of 10:45 AM/)).toBeTruthy();
  });

  it('is left out quietly without camp access or when it cannot load', async () => {
    for (const loadBrief of [async () => null, async () => { throw new Error('offline'); }]) {
      render(welcome({ loadBrief }));
      await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
      expect(screen.queryByText('Camps at a glance')).toBeNull();
      expect(screen.getByText('You could ask me')).toBeTruthy();
      cleanup();
    }
  });

  it('asks the server only when Zen is open on a camp screen, and not again within a minute', async () => {
    const loadBrief = vi.fn(async () => BRIEF);
    const { rerender } = render(welcome({ loadBrief, isOpen: false }));
    expect(loadBrief).not.toHaveBeenCalled();
    rerender(welcome({ loadBrief }));
    await screen.findByText('Camps at a glance');
    rerender(welcome({ loadBrief, isOpen: false }));
    rerender(welcome({ loadBrief }));
    expect(loadBrief).toHaveBeenCalledTimes(1);
    cleanup();
    render(welcome({ loadBrief, routeContext: { module: 'Finance One' } }));
    expect(loadBrief).toHaveBeenCalledTimes(1);
  });

  it('clients load it with their Client One session, staff with their own sign-in', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: BRIEF }), { status: 200 }));
    expect((await createGuestZenAdapter('client-one', () => 'session', fetchImpl).getBrief()).tiles).toHaveLength(2);
    expect(fetchImpl.mock.calls[0][0]).toMatch(/\/zen\/guest\/brief$/);
    expect(fetchImpl.mock.calls[0][1].headers['X-Zen-Pass']).toBe('client-one session');
    const older = createApiZenAdapter({ fetchImpl: async () => new Response('{}', { status: 404 }) });
    expect(await older.getBrief()).toBeNull();
  });

  it('camp cards carry a status in words, not colour alone', () => {
    render(
      <MemoryRouter>
        <ZenDataCard card={{ kind: 'records', items: [{ id: '1', title: 'Camp BMD-2', to: '/camp-one/manage?findCampId=BMD-2', badge: { text: 'Urgent', tone: 'danger"><img' }, fields: [{ label: 'Do next', value: 'Assign an HCW' }] }] }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Urgent').className).toBe('zen-badge zen-tone--plain');
    expect(screen.getByRole('link', { name: 'Camp BMD-2' }).getAttribute('href')).toBe('/camp-one/manage?findCampId=BMD-2');
  });
});
