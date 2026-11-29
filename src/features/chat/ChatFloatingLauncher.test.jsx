import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import ChatFloatingLauncher from './ChatFloatingLauncher.jsx';

vi.mock('../../shared/api.js', () => ({
  api: vi.fn(),
}));

vi.mock('./InternalChat.jsx', () => ({
  default: function MockInternalChat({ onUnreadChange }) {
    return (
      <div data-testid="internal-chat">
        <button type="button" onClick={() => onUnreadChange?.(0)}>
          mark-read
        </button>
      </div>
    );
  },
}));

import { api } from '../../shared/api.js';

describe('ChatFloatingLauncher', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockResolvedValue({ data: { count: 0 } });
  });

  afterEach(() => {
    cleanup();
  });

  it('shows blue icon when there are no unread messages', async () => {
    const { container } = render(<ChatFloatingLauncher />);
    const btn = await within(container).findByRole('button', { name: 'Messages' });
    const img = btn.querySelector('img');
    expect(img?.getAttribute('src')).toContain('chat-fab-blue.png');
  });

  it('shows red icon and badge when unread, and opens floating Messages panel', async () => {
    api.mockResolvedValue({ data: { count: 3 } });
    const { container } = render(<ChatFloatingLauncher />);
    const btn = await within(container).findByRole('button', { name: /Messages, 3 unread/i });
    const img = btn.querySelector('img');
    expect(img?.getAttribute('src')).toContain('chat-fab-red.png');
    expect(btn.querySelector('.chat-fab-btn__badge')?.textContent).toBe('3');

    fireEvent.click(btn);
    expect(within(container).getByRole('dialog', { name: 'Messages' })).toBeTruthy();
    expect(within(container).getByTestId('internal-chat')).toBeTruthy();
  });

  it('closes the panel when the launcher is clicked again', async () => {
    const { container } = render(<ChatFloatingLauncher />);
    const btn = await within(container).findByRole('button', { name: 'Messages' });
    fireEvent.click(btn);
    expect(within(container).getByRole('dialog', { name: 'Messages' })).toBeTruthy();
    fireEvent.click(btn);
    await waitFor(() => {
      expect(within(container).queryByRole('dialog', { name: 'Messages' })).toBeNull();
    });
  });
});
