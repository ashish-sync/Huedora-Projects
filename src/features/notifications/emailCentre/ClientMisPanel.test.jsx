import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coveredProgrammes, draftBody, draftError } from './clientMisDraft.js';

vi.mock('../../../shared/api.js', () => ({ api: vi.fn() }));

const { api } = await import('../../../shared/api.js');
const { default: ClientMisPanel } = await import('./ClientMisPanel.jsx');

const defaults = {
  clientId: '', programIds: [], frequency: 'daily', weekdays: [], dayOfMonth: 1, sendTime: '09:00',
  fromName: 'Tylo Care', replyTo: '', useSpocEmails: true, extraTo: [], cc: [], subject: 'MIS', message: 'Hello',
  includeSummary: true, attachExcel: true, columns: ['campId'], whenEmpty: 'send',
};
const options = {
  clients: [{
    _id: 'c1',
    name: 'Acme',
    programmes: [
      { _id: 'p1', name: 'Bone – BMD', spocEmails: ['spoc@acme.in'], isActive: true },
      { _id: 'p2', name: 'Heart – BMD', spocEmails: [], isActive: true },
    ],
  }],
  frequencies: [{ id: 'daily', label: 'Every day' }, { id: 'weekdays', label: 'On selected days' }],
  weekdays: [{ id: 1, label: 'Monday' }, { id: 2, label: 'Tuesday' }],
  maxDayOfMonth: 28,
  columns: [{ key: 'campId', label: 'Camp ID' }, { key: 'doctorName', label: 'Doctor Name' }],
  placeholders: ['client'],
  live: true, alertTo: 'alerts@tylo.in', sending: { enabled: true, dailyQuota: 100 },
  sender: { email: 'updates@tylo.in', replyTo: 'updates@tylo.in', bcc: 'copy@tylo.in' },
  defaults,
};
const saved = {
  ...defaults, _id: 'm1', clientId: 'c1', clientName: 'Acme', programmeLabel: 'All programmes', timing: 'Daily, 09:00 AM',
  emails: [
    { to: ['spoc@acme.in'], cc: [], isFull: false, programmes: 'Bone – BMD' },
    { to: ['head@acme.in'], cc: ['boss@acme.in'], isFull: true, programmes: 'All programmes' },
  ],
  warnings: ['No SPOC email: Heart – BMD.'], status: 'paused', lastTestAt: null, nextAt: null, lastRun: null,
};
const run = {
  _id: 'm1:2026-12-18', kind: 'scheduled', status: 'partial', startedAt: '2026-12-18T03:30:00Z', startedByEmail: '', practiceTo: '',
  periodLabel: '01-12-2026 to 18-12-2026', error: '',
  emails: [
    { key: 'bone', to: ['spoc@acme.in'], cc: [], programmes: 'Bone – BMD', campCount: 8, status: 'sent', sentAt: '2026-12-18T03:31:00Z', error: '' },
    { key: 'all', to: ['head@acme.in'], cc: [], programmes: 'All programmes', campCount: 9, status: 'failed', sentAt: null, error: 'Mailbox full' },
  ],
};

function setup(rows = [], { live = true } = {}) {
  api.mockImplementation(async (url, opts = {}) => {
    if (url === '/client-mis' && opts.method === 'POST') return { data: { ...saved, ...opts.body } };
    if (url === '/client-mis') return { data: rows };
    if (url === '/client-mis/options') return { data: { ...options, live } };
    if (url.endsWith('/history')) return { data: [run] };
    if (url.endsWith('/status')) return { data: { ...saved, status: opts.body.status, nextAt: '2026-12-21T03:30:00Z' } };
    if (url.endsWith('/send') || url.endsWith('/send-again')) return { data: { emails: 2, practiceTo: live ? '' : 'me@tylo.in', periodLabel: 'December' } };
    if (url.endsWith('/test')) return { data: { to: 'me@tylo.in', campCount: 3, periodLabel: '18-12-2026', sent: 2, total: 2 } };
    if (url === '/client-mis/preview') {
      const part = (to, doctor, isFull) => ({
        to: [to], cc: [], isFull, programmes: isFull ? 'All programmes' : 'Bone – BMD', subject: 'Acme MIS', html: '<p>Hi</p>',
        campCount: 8, skipped: false, file: { name: 'Acme.xlsx', headers: ['Camp ID', 'Doctor'], sampleRows: [['26-12-0001', doctor]] },
      });
      return {
        data: {
          periodLabel: '18-12-2026', bcc: 'copy@tylo.in', campCount: 9, unsentCamps: 1, withoutSpoc: ['Heart – BMD'],
          emails: [part('spoc@acme.in', 'Dr Bone', false), part('head@acme.in', 'Dr All', true)],
        },
      };
    }
    throw new Error(`unexpected ${url}`);
  });
  render(<ClientMisPanel userEmail="me@tylo.in" />);
  return userEvent.setup();
}

const calls = (method) => api.mock.calls.filter(([, opts]) => opts?.method === method);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('Client MIS', () => {
  it('adds an MIS with the chosen days, programme, To and CC', async () => {
    const user = setup();
    await screen.findByText('No client MIS yet');
    await user.click(screen.getByRole('button', { name: 'Add client MIS' }));
    await user.click(screen.getByRole('button', { name: 'Save MIS' }));
    expect(screen.getByText('Choose a client.')).toBeTruthy();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Client' }), 'c1');
    expect(screen.getByText(/goes to spoc@acme\.in/).textContent).toBe('Bone – BMD goes to spoc@acme.in');
    expect(screen.getByText(/No SPOC email: Heart – BMD/)).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'Bone – BMD' }));
    expect(screen.queryByText(/No SPOC email/)).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Send' }), 'weekdays');
    await user.click(screen.getByRole('checkbox', { name: 'Monday' }));
    await user.type(screen.getByLabelText('Send all camps to'), 'A@acme.in, b@acme.in');
    await user.type(screen.getByLabelText('CC'), 'boss');
    await user.click(screen.getByRole('button', { name: 'Save MIS' }));
    expect(screen.getByText(/CC “boss” is invalid/)).toBeTruthy();
    expect(calls('POST')).toHaveLength(0);

    await user.type(screen.getByLabelText('CC'), '@acme.in');
    await user.click(screen.getByRole('button', { name: 'Save MIS' }));
    await screen.findByText(/MIS saved for Acme/);
    expect(calls('POST')[0][1].body).toMatchObject({
      clientId: 'c1', programIds: ['p1'], frequency: 'weekdays', weekdays: [1],
      extraTo: ['a@acme.in', 'b@acme.in'], cc: ['boss@acme.in'],
    });
  });

  it('lists who gets it and what is missing, and asks before sending a test', async () => {
    const user = setup([saved]);
    expect(await screen.findByText('gets Bone – BMD')).toBeTruthy();
    expect(screen.getByText(/head@acme\.in, boss@acme\.in \(CC\)/).textContent).toMatch(/gets all camps/);
    expect(screen.getByText('No SPOC email: Heart – BMD.')).toBeTruthy();
    expect(screen.getByText('Paused')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Acme/ }));
    await user.click(screen.getByRole('menuitem', { name: /Send test to me/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/split into 2 emails\. All of them go to me@tylo\.in.*do not get it/)).toBeTruthy();
    expect(calls('POST')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Send test' }));
    await waitFor(() => expect(screen.getByText(/2 of 2 test emails sent to me@tylo.in/)).toBeTruthy());
  });
});

describe('Client MIS sending', () => {
  const choose = async (user, item) => {
    await user.click(await screen.findByRole('button', { name: /Acme/ }));
    await user.click(screen.getByRole('menuitem', { name: item }));
    return screen.getByRole('dialog');
  };

  it('names everyone who will get it before it is turned on', async () => {
    const user = setup([saved]);
    const dialog = await choose(user, 'Turn on');
    expect(within(dialog).getByText(/2 emails each time, to spoc@acme\.in, head@acme\.in, boss@acme\.in, with a hidden copy to copy@tylo\.in/)).toBeTruthy();
    expect(calls('POST')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText(/is on\. Next: 21-12-2026 09:00 AM/)).toBeTruthy();
    expect(calls('POST')[0]).toEqual(['/client-mis/m1/status', { method: 'POST', body: { status: 'active' } }]);
  });

  it('can be paused, and shows when the next one goes', async () => {
    const user = setup([{ ...saved, status: 'active', nextAt: '2026-12-21T03:30:00Z', lastRun: run }]);
    expect(await screen.findByText('Next: 21-12-2026 09:00 AM')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Partly sent')).toBeTruthy();
    const dialog = await choose(user, 'Pause');
    await user.click(within(dialog).getByRole('button', { name: 'Pause' }));
    await screen.findByText('The MIS for Acme is paused.');
    expect(calls('POST')[0][1].body).toEqual({ status: 'paused' });
  });

  it('says that a practice site never emails the client', async () => {
    const user = setup([saved], { live: false });
    expect(await screen.findByText(/Practice site: nothing here goes to clients/)).toBeTruthy();
    const dialog = await choose(user, 'Send now');
    expect(within(dialog).getByText(/all to you \(me@tylo\.in\)\. Clients get nothing/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Send now' }));
    expect(await screen.findByText(/2 emails for December on the way to you \(me@tylo\.in\) as practice/)).toBeTruthy();
  });

  it('shows each email and sends only a failed one again, after asking', async () => {
    const user = setup([saved]);
    await choose(user, 'Sending history');
    expect(await screen.findByText('Mailbox full')).toBeTruthy();
    expect(screen.getByText('18-12-2026 09:01 AM')).toBeTruthy();
    const menus = within(screen.getByRole('dialog')).getAllByRole('button', { name: /18-12-2026/ });
    expect(menus).toHaveLength(1);
    await user.click(menus[0]);
    expect(screen.getByText(/A fresh MIS, up to today, goes to head@acme\.in/)).toBeTruthy();
    expect(calls('POST')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(calls('POST')).toEqual([
      ['/client-mis/m1/send-again', { method: 'POST', body: { runId: 'm1:2026-12-18', key: 'all' } }],
    ]));
  });
});

describe('Client MIS preview', () => {
  it('shows each separate email and the camps that reach nobody, and sends nothing', async () => {
    const user = setup([saved]);
    await screen.findByText('Paused');
    await user.click(screen.getByRole('button', { name: /Acme/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Preview' }));
    expect(await screen.findByText('First 1 of 8 camps')).toBeTruthy();
    expect(screen.getByText('Dr Bone')).toBeTruthy();
    expect(screen.getByText('copy@tylo.in')).toBeTruthy();
    expect(screen.getByText(/1 camp of 9 would reach nobody.*Heart – BMD/)).toBeTruthy();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Email to show' }), '1');
    expect(screen.getByText('Dr All')).toBeTruthy();
    expect(screen.queryByText('Dr Bone')).toBeNull();
    expect(calls('POST').map(([url]) => url)).toEqual(['/client-mis/preview']);
  });
});

describe('Client MIS form values', () => {
  const draft = { ...defaults, clientId: 'c1' };

  it('names the first thing to fix', () => {
    expect(draftError(draft)).toBe('');
    expect(draftError({ ...draft, frequency: 'weekdays' })).toBe('Choose at least one day.');
    expect(draftError({ ...draft, replyTo: 'a@b.in, c@d.in' })).toBe('Reply-to can be only one address.');
    expect(draftError({ ...draft, includeSummary: false, attachExcel: false })).toMatch(/Include the summary/);
    expect(draftError({ ...draft, columns: [] })).toMatch(/Excel column/);
  });

  it('saves typed emails as lists and leaves inactive programmes out of "all"', () => {
    expect(draftBody(draft, { toText: 'X@a.in; y@a.in', ccText: '' })).toMatchObject({ extraTo: ['x@a.in', 'y@a.in'], cc: [] });
    const programmes = [{ _id: 'a', isActive: true }, { _id: 'b', isActive: false }];
    expect(coveredProgrammes(draft, { programmes }).map((p) => p._id)).toEqual(['a']);
  });
});
