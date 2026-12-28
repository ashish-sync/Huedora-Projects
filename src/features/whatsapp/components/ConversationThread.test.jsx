import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../whatsappApi.js', () => ({
  whatsappApi: { messages: vi.fn(), markRead: vi.fn(), markAnswered: vi.fn(), setGroup: vi.fn(), send: vi.fn(), retryMessage: vi.fn(), media: vi.fn() },
}));
const { whatsappApi } = await import('../whatsappApi.js');
const { default: ConversationThread } = await import('./ConversationThread.jsx');
const { default: WhatsAppText } = await import('./WhatsAppText.jsx');

const soon = () => new Date(Date.now() + 3_600_000).toISOString();
const conversation = (over = {}) => ({
  id: 'c1', contact: { id: 'w1', displayName: 'Asha Patil', phoneMasked: '+91 90•••••001' }, unreadCount: 0, waitingSince: null, serviceWindowExpiresAt: soon(), ...over,
});
const message = (over = {}) => ({ id: 'm1', direction: 'outbound', type: 'text', body: 'Hi', status: 'read', createdAt: new Date().toISOString(), buttons: [], ...over });
const show = (over = {}, props = {}) => render(<ConversationThread conversation={conversation(over)} canSend canManage onChanged={() => {}} {...props} />);

beforeEach(() => {
  vi.clearAllMocks();
  whatsappApi.messages.mockResolvedValue({ data: [message()], meta: { hasMore: false } });
  whatsappApi.markRead.mockResolvedValue({});
  whatsappApi.markAnswered.mockResolvedValue({});
  whatsappApi.send.mockResolvedValue({ data: {} });
});
afterEach(cleanup);

describe('ConversationThread', () => {
  it('shows bold text, buttons and who sent it', async () => {
    whatsappApi.messages.mockResolvedValue({ data: [message({ body: '*Status:* Confirmed', sourceModule: 'zen', buttons: ['My camps'] })] });
    show();
    expect((await screen.findByText('Status:')).tagName).toBe('STRONG');
    expect(screen.getByText('My camps')).toBeTruthy();
    expect(screen.getByText('Zen')).toBeTruthy();
  });

  it('shows which camp file Zen sent', async () => {
    whatsappApi.messages.mockResolvedValue({ data: [message({ type: 'document', body: '*Doctor Form (DF)*', file: { name: 'RAODF.pdf' }, sourceModule: 'zen' })] });
    show();
    expect(await screen.findByText('RAODF.pdf')).toBeTruthy();
    expect(screen.getByText('Doctor Form (DF)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open file' })).toBeNull();
  });

  it('marks a waiting person as answered, and a new message in the open chat as read', async () => {
    const user = userEvent.setup();
    const { rerender } = show({ waitingSince: new Date().toISOString() });
    await user.click(screen.getByRole('button', { name: /Mark as answered/ }));
    expect(whatsappApi.markAnswered).toHaveBeenCalledWith('c1');
    expect(whatsappApi.markRead).not.toHaveBeenCalled();
    rerender(<ConversationThread conversation={conversation({ unreadCount: 1 })} canSend onChanged={() => {}} />);
    await waitFor(() => expect(whatsappApi.markRead).toHaveBeenCalledWith('c1'));
  });

  it('moves someone to another group, and back to automatic', async () => {
    const user = userEvent.setup();
    whatsappApi.setGroup.mockResolvedValue({});
    const onChanged = vi.fn();
    const { rerender } = show({ group: 'unknown' }, { onChanged });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'Client');
    expect(whatsappApi.setGroup).toHaveBeenCalledWith('c1', 'client');
    expect(onChanged).toHaveBeenCalled();
    rerender(<ConversationThread conversation={conversation({ group: 'client', groupChosen: true })} canSend onChanged={onChanged} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'Sort automatically');
    expect(whatsappApi.setGroup).toHaveBeenLastCalledWith('c1', '');
  });

  it('keeps an unsent reply when another conversation is opened', async () => {
    const user = userEvent.setup();
    const { rerender } = show();
    await user.type(screen.getByRole('textbox', { name: 'Reply' }), 'Half a rep');
    rerender(<ConversationThread conversation={conversation({ id: 'c2' })} canSend />);
    expect(screen.getByRole('textbox', { name: 'Reply' }).value).toBe('');
    rerender(<ConversationThread conversation={conversation()} canSend />);
    expect(screen.getByRole('textbox', { name: 'Reply' }).value).toBe('Half a rep');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(whatsappApi.send.mock.calls[0][0]).toMatchObject({ to: { waContactId: 'w1' }, text: 'Half a rep' });
  });

  it('offers a template after 24 hours, and nothing while sending is off', async () => {
    const { rerender } = show({ serviceWindowExpiresAt: null });
    expect(screen.getByRole('button', { name: /Choose a template/ })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Reply' })).toBeNull();
    rerender(<ConversationThread conversation={conversation()} canSend sendingOn={false} />);
    expect(screen.getByText(/switched off, so you cannot reply/)).toBeTruthy();
  });

  it('asks for a reason before sending an unconfirmed message again', async () => {
    const user = userEvent.setup();
    whatsappApi.retryMessage.mockResolvedValue({});
    whatsappApi.messages.mockResolvedValue({ data: [message({ status: 'ambiguous', canRetry: true })] });
    show();
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(whatsappApi.retryMessage).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: 'Reason' }), 'They did not get it');
    await user.click(screen.getByRole('button', { name: 'Send again' }));
    expect(whatsappApi.retryMessage).toHaveBeenCalledWith('m1', 'They did not get it');
  });

  it('does not offer to retry what can never be delivered', async () => {
    whatsappApi.messages.mockResolvedValue({ data: [message({ status: 'failed', canRetry: false, lastError: { code: '131026' } })] });
    show();
    expect(await screen.findByText(/not on WhatsApp/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('formats text like WhatsApp and never as HTML', () => {
    const { container } = render(<p><WhatsAppText>{'*a* camp_day_plan 2*3*4 <b>x</b> https://tylo.systems/e/1.'}</WhatsAppText></p>);
    expect(container.querySelectorAll('strong')).toHaveLength(1);
    expect(container.querySelectorAll('em, b')).toHaveLength(0);
    expect(container.querySelector('a').getAttribute('href')).toBe('https://tylo.systems/e/1');
    expect(container.textContent).toBe('*a* camp_day_plan 2*3*4 <b>x</b> https://tylo.systems/e/1.'.replace('*a*', 'a'));
  });
});
