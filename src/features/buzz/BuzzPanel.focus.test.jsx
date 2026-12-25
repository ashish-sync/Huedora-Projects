/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { __resetOverlayStackForTests } from '../../components/ui/overlayStack.js';
import BuzzPanel from './BuzzPanel.jsx';

vi.mock('../../shared/api.js', () => ({ api: async () => ({ data: [], meta: { total: 0 } }) }));
vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({
    user: { id: 'u-me', fullName: 'Local Admin' },
    isSuperAdmin: () => false,
    can: () => true,
    loading: false,
  }),
}));

let focusDialog;

beforeEach(() => {
  focusDialog = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((run) => focusDialog.push(run));
});

afterEach(() => {
  cleanup();
  __resetOverlayStackForTests();
  vi.restoreAllMocks();
});

// The dialog sets its focus one frame after opening. On a slow machine that lands mid-sentence:
// if it went to Close, the next space would press Close and lose the post.
it.each(['Post', 'Poll'])('keeps the %s dialog open when its focus arrives while typing', async (kind) => {
  const user = userEvent.setup();
  render(<BuzzPanel />);
  await user.click(await screen.findByRole('button', { name: 'Create' }));
  await user.click(await screen.findByRole('menuitem', { name: kind }));

  const text = within(await screen.findByRole('dialog')).getByLabelText(/What is happening|Question/i);
  await user.click(text);
  await user.keyboard('Camp');
  focusDialog.forEach((run) => run());
  await user.keyboard(' One is live');

  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(text.value).toBe('Camp One is live');
});
