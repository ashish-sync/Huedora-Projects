import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../whatsappApi.js', () => ({
  whatsappApi: {
    searchRecipients: vi.fn(),
    previewRecipient: vi.fn(),
    send: vi.fn(),
  },
}));

const { whatsappApi } = await import('../whatsappApi.js');
const { default: ComposeMessageDialog } = await import('./ComposeMessageDialog.jsx');

const TEMPLATE = {
  id: 'tpl_1',
  name: 'camp_reminder',
  language: 'en',
  category: 'UTILITY',
  status: 'APPROVED',
  usable: true,
  analysis: { bodyText: 'Hi {{1}}, camp at {{2}} on {{3}}.', bodyParamCount: 3, headerParamCount: 0, headerText: '', footerText: '', buttons: [] },
};

function preview(overrides = {}) {
  return {
    data: {
      recipientSource: 'directory',
      windowOpen: false,
      canSendText: false,
      textBlockedReason: 'Reply window closed',
      canSendTemplate: true,
      needsAttestation: false,
      contact: { optedOut: false },
      ...overrides,
    },
  };
}

async function fillTemplate(user) {
  await user.selectOptions(await screen.findByRole('combobox', { name: 'Template' }), 'camp_reminder|en');
  await user.type(screen.getByRole('textbox', { name: 'Value {{1}}' }), 'Asha');
  await user.type(screen.getByRole('textbox', { name: 'Value {{2}}' }), 'Pune');
  await user.type(screen.getByRole('textbox', { name: 'Value {{3}}' }), 'Monday');
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

describe('ComposeMessageDialog', () => {
  it('reuses the same idempotency key when a send fails on the network, and renews it after success', async () => {
    const user = userEvent.setup();
    whatsappApi.previewRecipient.mockResolvedValue(preview());
    whatsappApi.send
      .mockRejectedValueOnce(Object.assign(new Error('Network error'), { status: 0 }))
      .mockResolvedValueOnce({ data: { id: 'wam_1', conversationId: 'wac_1' } });
    const onSent = vi.fn();

    render(
      <ComposeMessageDialog
        open
        onClose={() => {}}
        onSent={onSent}
        templates={[TEMPLATE]}
        initialRecipient={{ waContactId: 'wct_1', displayName: 'Asha' }}
      />,
    );
    await fillTemplate(user);
    const send = screen.getByRole('button', { name: 'Send' });

    await user.click(send);
    expect(await screen.findByText('Network error')).toBeTruthy();
    await user.click(send);
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));

    const [firstBody, firstKey] = whatsappApi.send.mock.calls[0];
    const [, secondKey] = whatsappApi.send.mock.calls[1];
    expect(firstKey).toBeTruthy();
    expect(secondKey).toBe(firstKey);
    expect(firstBody).toEqual({
      to: { waContactId: 'wct_1' },
      type: 'template',
      purpose: 'transactional',
      template: { name: 'camp_reminder', language: 'en', params: ['Asha', 'Pune', 'Monday'], headerParams: [] },
    });
  });

  it('uses a new key after a policy block (422) so the next attempt is a new message', async () => {
    const user = userEvent.setup();
    whatsappApi.previewRecipient.mockResolvedValue(preview());
    whatsappApi.send
      .mockRejectedValueOnce(Object.assign(new Error('Recipient opted out'), { status: 422 }))
      .mockResolvedValueOnce({ data: { id: 'wam_2' } });

    render(<ComposeMessageDialog open onClose={() => {}} onSent={() => {}} templates={[TEMPLATE]} initialRecipient={{ waContactId: 'wct_1' }} />);
    await fillTemplate(user);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Recipient opted out');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(whatsappApi.send).toHaveBeenCalledTimes(2));
    expect(whatsappApi.send.mock.calls[1][1]).not.toBe(whatsappApi.send.mock.calls[0][1]);
  });

  it('requires a consent basis and evidence before messaging an external number', async () => {
    const user = userEvent.setup();
    whatsappApi.previewRecipient.mockResolvedValue(preview({ recipientSource: 'external', needsAttestation: true, canSendTemplate: false, templateBlockedCode: 'CONSENT_REQUIRED' }));
    whatsappApi.send.mockResolvedValue({ data: { id: 'wam_3' } });

    render(<ComposeMessageDialog open onClose={() => {}} onSent={() => {}} templates={[TEMPLATE]} canSendExternal />);
    await user.click(screen.getByRole('tab', { name: 'Mobile number' }));
    await user.type(screen.getByRole('textbox', { name: 'Mobile number' }), '9876543210');
    await waitFor(() => expect(whatsappApi.previewRecipient).toHaveBeenCalled(), { timeout: 2000 });
    expect(whatsappApi.previewRecipient.mock.calls[0][0].to).toEqual({ phone: '9876543210' }); // server applies the default country code

    await fillTemplate(user);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Choose how they agreed')).toBeTruthy();
    expect(whatsappApi.send).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByRole('combobox', { name: 'How did they agree to WhatsApp messages?' }), 'explicit_consent');
    await user.type(screen.getByRole('textbox', { name: 'Evidence / note' }), 'Signed form at Pune camp');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(whatsappApi.send).toHaveBeenCalledTimes(1));
    expect(whatsappApi.send.mock.calls[0][0].attestation).toEqual({ basis: 'explicit_consent', evidence: 'Signed form at Pune camp' });
  });

  it('blocks invalid template values (newlines) before calling the server', async () => {
    const user = userEvent.setup();
    whatsappApi.previewRecipient.mockResolvedValue(preview());
    render(<ComposeMessageDialog open onClose={() => {}} onSent={() => {}} templates={[TEMPLATE]} initialRecipient={{ waContactId: 'wct_1' }} />);
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Template' }), 'camp_reminder|en');
    await user.type(screen.getByRole('textbox', { name: 'Value {{1}}' }), 'Asha     Rao');
    await user.type(screen.getByRole('textbox', { name: 'Value {{2}}' }), 'Pune');
    await user.type(screen.getByRole('textbox', { name: 'Value {{3}}' }), 'Mon');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(whatsappApi.send).not.toHaveBeenCalled();
  });

  it('shows the server block reason and disables Send for opted-out recipients', async () => {
    whatsappApi.previewRecipient.mockResolvedValue(preview({ canSendTemplate: false, templateBlockedCode: 'OPTED_OUT', templateBlockedReason: 'This person has opted out of WhatsApp messages.', contact: { optedOut: true } }));
    render(<ComposeMessageDialog open onClose={() => {}} onSent={() => {}} templates={[TEMPLATE]} initialRecipient={{ waContactId: 'wct_1' }} />);
    expect(await screen.findByText('This person has opted out of WhatsApp messages.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' }).disabled).toBe(true);
  });
});
