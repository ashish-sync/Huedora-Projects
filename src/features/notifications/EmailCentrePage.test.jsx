import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../shared/api.js', () => ({ api: vi.fn() }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ user: { email: 'me@example.com' } }) }));

const { api } = await import('../../shared/api.js');
const { default: EmailCentrePage } = await import('./EmailCentrePage.jsx');
const { default: HeldEmailNotice } = await import('./HeldEmailNotice.jsx');

function overview(overrides = {}) {
  return {
    settings: {
      enabled: false,
      dailyQuota: 100,
      digest: { daily: true, weekly: true, monthly: true },
      smtp: { configured: true, host: 'smtp.example.com', port: 465, user: 'ops@example.com', fromEmail: 'ops@example.com', passwordConfigured: true },
      ...overrides.settings,
    },
    stats: { queued: 4, failed: 1, sentToday: 10, transportConfigured: true, ...overrides.stats },
    templates: [{ code: 'critical-action', name: 'Critical Action Required', subject: '{{subject}}', html: '<p>{{message}}</p>', text: '{{message}}', customized: true }],
    triggers: [
      { code: 'account-password-reset', name: 'Password reset link', module: 'account', level: 'critical', emailMode: 'immediate', emailEnabled: true, alwaysOn: true, recipientRule: 'account_owner', templateCode: 'critical-action' },
      { code: 'camp-digest', name: 'Camp Monitoring Daily Digest', module: 'report', level: 'formal', emailMode: 'digest', digestCadence: 'daily', emailEnabled: true, recipientRule: 'coordinators', templateCode: 'critical-action' },
    ],
    recentFailures: [{ _id: 'f1', subject: 'Envelope for Ravi', to: ['ravi@example.com'], status: 'failed', lastError: 'Mailbox full' }],
    recentQueue: [],
  };
}

function setup(path = '/email-centre', data = overview()) {
  api.mockImplementation(async (url, opts = {}) => {
    if (url === '/email-center/overview') return { data };
    if (url === '/email-center/deliveries/clear') return { data: { status: opts.body.status, deleted: 4, remaining: 0 } };
    if (url.startsWith('/email-center/deliveries')) return { data: data.recentFailures };
    if (opts.method) return { data: {} };
    throw new Error(`unexpected ${url}`);
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <EmailCentrePage />
    </MemoryRouter>,
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const inTenMinutes = () => new Date(Date.now() + 600_000).toISOString();

describe('mistakes in emails', () => {
  const held = { _id: 'h1', subject: 'Acme MIS', to: ['spoc@acme.example'], status: 'queued', heldUntil: inTenMinutes(), meta: { runId: 'r1' } };
  const sent = { _id: 's1', subject: 'Camp time', to: ['dr@clinic.example'], status: 'sent', sentAt: '2026-12-29T04:00:00.000Z', triggerCode: 'document-one-direct' };

  function setupWith(row, correction) {
    setup('/email-centre?tab=activity', { ...overview(), recentFailures: [row] });
    const base = api.getMockImplementation();
    api.mockImplementation(async (url, opts) => {
      if (url.endsWith('/correction')) return { data: correction };
      if (url.endsWith('/cancel')) return { data: { cancelled: 2, tooLate: 0 } };
      if (url.endsWith('/correct')) return { data: { emails: 1, heldUntil: null } };
      return base(url, opts);
    });
  }

  it('cancels a whole MIS on hold, only with a reason', async () => {
    const user = userEvent.setup();
    setupWith(held);
    await user.click(await screen.findByText('Acme MIS'));
    await user.click(await screen.findByRole('button', { name: 'Cancel sending' }));
    const confirm = screen.getByRole('button', { name: 'Cancel email' });
    expect(confirm.disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /Every programme of this MIS/ }));
    await user.type(screen.getByLabelText(/^Reason/), 'Wrong dates');
    await user.click(confirm);
    expect(api).toHaveBeenCalledWith('/email-center/deliveries/h1/cancel', { method: 'POST', body: { wholeMis: true, reason: 'Wrong dates' } });
    expect(await screen.findByText('2 emails cancelled. Nobody received them.')).toBeTruthy();
  });

  it('corrects a sent email, saying who gets what first', async () => {
    const user = userEvent.setup();
    setupWith(sent, { kind: 'typed', to: ['dr@clinic.example'], cc: [], message: 'At 9.' });
    await user.click(await screen.findByText('Camp time'));
    await user.click(await screen.findByRole('button', { name: 'Sent by mistake' }));
    await user.click(await screen.findByRole('radio', { name: /Wrong content/ }));
    const box = screen.getByLabelText('Corrected message');
    await user.clear(box);
    await user.type(box, 'At 10.');
    expect(screen.getByText('dr@clinic.example will be asked to ignore the first email and get your corrected text.')).toBeTruthy();
    const send = screen.getByRole('button', { name: 'Send correction' });
    expect(send.disabled).toBe(true);
    await user.type(screen.getByLabelText(/^Reason/), 'Wrong time');
    await user.click(send);
    const [, { body }] = api.mock.calls.find(([url]) => url.endsWith('/correct'));
    expect(body).toMatchObject({ mistake: 'content', message: 'At 10.', reason: 'Wrong time' });
  });

  it('will not send a corrected MIS that was changed and not tested', async () => {
    const user = userEvent.setup();
    setupWith({ ...sent, triggerCode: 'client-mis' }, {
      kind: 'mis', to: ['a@acme.example'], cc: [], now: { to: ['a@acme.example'], cc: [] }, problem: 'The MIS was changed. Send yourself a test first, then come back here.',
    });
    await user.click(await screen.findByText('Camp time'));
    await user.click(await screen.findByRole('button', { name: 'Sent by mistake' }));
    await user.click(await screen.findByRole('radio', { name: /Wrong content/ }));
    await user.type(screen.getByLabelText(/^Reason/), 'Wrong count');
    expect(screen.getByText(/Send yourself a test first/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send correction' }).disabled).toBe(true);
    await user.click(screen.getByRole('radio', { name: /Wrong person/ }));
    expect(screen.getByRole('button', { name: 'Send correction' }).disabled).toBe(false);
  });
});

describe('HeldEmailNotice', () => {
  it('lets the sender cancel until it leaves', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ data: { cancelled: 1 } });
    render(<HeldEmailNotice email={{ deliveryId: 'd1', heldUntil: inTenMinutes(), to: 'dr@clinic.example' }} />);
    await user.click(screen.getByRole('button', { name: 'Cancel email' }));
    expect(api).toHaveBeenCalledWith('/email-center/deliveries/d1/cancel', { method: 'POST', body: { undo: true } });
    expect(await screen.findByText(/cancelled\. It was not sent/)).toBeTruthy();
  });
});

describe('EmailCentrePage', () => {
  it('leads with a clear status and a single next step when paused', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Sending is paused' })).toBeTruthy();
    expect(screen.getByText(/4 waiting/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Turn sending on' })).toBeTruthy();
    // The Activity tab shows the failure count.
    expect(screen.getByRole('tab', { name: /^Activity\s*1\s*failed$/ })).toBeTruthy();
  });

  it('asks before turning sending on, then saves only the enabled flag change', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: 'Turn sending on' }));
    expect(screen.getByText(/4 waiting email\(s\) will start going out/)).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Turn sending on' }).at(-1));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/settings', expect.objectContaining({ method: 'PUT' })));
    const body = api.mock.calls.find(([u, o]) => u === '/email-center/settings' && o?.method === 'PUT')[1].body;
    expect(body).toMatchObject({ enabled: true, dailyQuota: 100 });
  });

  it('opens old ?tab=triggers links on the rules tab, grouped by module', async () => {
    setup('/email-centre?tab=triggers');
    expect(await screen.findByRole('heading', { name: 'Account & Security' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeTruthy();
    expect(screen.getByText('In a daily summary')).toBeTruthy();
    expect(screen.getAllByText('The account owner').length).toBeGreaterThan(0);
  });

  it('switches a rule off after a warning, and offers no switch for password resets', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=rules');
    expect(await screen.findByText('Always on')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Password reset link: email' })).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Camp Monitoring Daily Digest: email' }));
    await user.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/triggers/camp-digest', {
      method: 'PATCH',
      body: { emailEnabled: false },
    }));
    expect(await screen.findByText('Camp Monitoring Daily Digest turned off.')).toBeTruthy();
  });

  it('saves new template wording, and restores the original after asking', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=templates');
    await user.click(await screen.findByRole('tab', { name: 'Edit' }));
    await user.type(screen.getByLabelText(/^Subject/), ' now');
    await user.click(screen.getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/templates/critical-action', {
      method: 'PATCH',
      body: { subject: '{{subject}} now', html: '<p>{{message}}</p>', text: '{{message}}' },
    }));
    await user.click(await screen.findByRole('button', { name: 'Restore original' }));
    await user.click(screen.getAllByRole('button', { name: 'Restore original' }).at(-1));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/templates/critical-action/restore', { method: 'POST', body: {} }));
  });

  it('clicking the Failed tile opens Activity filtered to failures', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: /^1 Failed/ }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/deliveries?limit=100&status=failed'));
    expect(await screen.findByRole('tab', { name: 'Failed 1', selected: true })).toBeTruthy();
  });

  it('clears waiting emails only after a warning and a remark, then refreshes the counts', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=activity');
    await user.click(await screen.findByRole('button', { name: 'Clear waiting' }));
    const dialog = screen.getByRole('dialog', { name: 'Clear 4 waiting emails?' });
    expect(within(dialog).getByText(/will never be sent/)).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Clear waiting' });
    expect(confirm.disabled).toBe(true);

    await user.type(within(dialog).getByLabelText(/Deletion remark/), 'Old test emails');
    const before = api.mock.calls.filter(([u]) => u === '/email-center/overview').length;
    await user.click(confirm);
    expect(await screen.findByText('4 waiting emails cleared.')).toBeTruthy();
    expect(api).toHaveBeenCalledWith('/email-center/deliveries/clear', {
      method: 'POST',
      body: { status: 'queued', deletionReason: 'Old test emails' },
    });
    expect(api.mock.calls.filter(([u]) => u === '/email-center/overview').length).toBe(before + 1);
  });

  it('deletes one email from its row menu without opening the email', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=activity');
    await user.click(await screen.findByRole('button', { name: 'Actions: Envelope for Ravi' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete “Envelope for Ravi”?' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.type(within(dialog).getByLabelText(/Deletion remark/), 'Wrong address');
    await user.click(within(dialog).getByRole('button', { name: 'Delete email' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/email-center/deliveries/f1', {
      method: 'DELETE',
      body: { deletionReason: 'Wrong address' },
    }));
  });

  it('keeps the reason visible when an email cannot be deleted', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=activity');
    const answer = api.getMockImplementation();
    api.mockImplementation((url, opts) =>
      opts?.method === 'DELETE' ? Promise.reject(new Error('This email is being sent right now.')) : answer(url, opts));
    await user.click(await screen.findByRole('button', { name: 'Actions: Envelope for Ravi' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.type(screen.getByLabelText(/Deletion remark/), 'Wrong address');
    await user.click(screen.getByRole('button', { name: 'Delete email' }));
    expect(await screen.findByText('This email is being sent right now.')).toBeTruthy();
  });

  it('offers only the clear button that matches the filter, and none when there is nothing to clear', async () => {
    setup('/email-centre?tab=activity&status=sent', overview({ stats: { sent: 2 } }));
    expect(await screen.findByRole('button', { name: 'Clear sent' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear waiting' })).toBeNull();
    cleanup();
    setup('/email-centre?tab=activity', overview({ stats: { queued: 0, sent: 0 } }));
    await screen.findByRole('button', { name: 'Actions: Envelope for Ravi' });
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull();
  });

  it('warns before leaving Settings with unsaved changes', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=settings');
    const limit = await screen.findByLabelText('Emails per day');
    await user.clear(limit);
    await user.type(limit, '150');
    expect(screen.getByText('You have unsaved changes.')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByRole('dialog', { name: 'Leave without saving?' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('Emails per day').value).toBe('150');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      const put = api.mock.calls.find(([u, o]) => u === '/email-center/settings' && o?.method === 'PUT');
      expect(put?.[1].body.dailyQuota).toBe('150');
    });
  });

  it('blocks saving a daily limit above the hosting limit', async () => {
    const user = userEvent.setup();
    setup('/email-centre?tab=settings');
    const hosting = await screen.findByLabelText('Provider limit per day');
    await user.clear(hosting);
    await user.type(hosting, '50');
    expect(screen.getByText(/above the hosting limit/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' }).disabled).toBe(true);
  });
});
