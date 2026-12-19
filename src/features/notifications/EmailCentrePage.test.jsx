import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../shared/api.js', () => ({ api: vi.fn() }));
vi.mock('../../shared/auth.jsx', () => ({ useAuth: () => ({ user: { email: 'me@example.com' } }) }));

const { api } = await import('../../shared/api.js');
const { default: EmailCentrePage } = await import('./EmailCentrePage.jsx');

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
