import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ContactDirectoryPage from './ContactDirectoryPage.jsx';

const allowed = vi.hoisted(() => ({ write: false, remove: false }));
vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({ can: () => allowed.write, canDelete: () => allowed.remove, isSuperAdmin: () => allowed.remove }),
}));
vi.mock('../../shared/api.js', () => ({
  api: async (path) => ({
    data: path.startsWith('/contacts/directory?') ? [{ _id: 'a', name: 'Asha', contact: '9000000001', email: 'a@x.test', createdAt: '2026-12-17T21:32:23.298Z' }] : [],
  }),
  apiFetch: vi.fn(),
}));
afterEach(cleanup);

it.each([
  { write: true, remove: true, buttons: ['WhatsApp Asha: 9000000001', 'Email Asha: a@x.test', 'Actions: Asha'], menu: ['Edit', 'Delete'] },
  { write: true, remove: false, buttons: ['WhatsApp Asha: 9000000001', 'Email Asha: a@x.test', 'Actions: Asha'], menu: ['Edit'] },
  { write: false, remove: true, buttons: ['Actions: Asha'], menu: ['Delete'] },
  { write: false, remove: false, buttons: [], menu: [] },
])('shows only the row buttons allowed: write $write, delete $remove', async ({ buttons, menu, ...rights }) => {
  Object.assign(allowed, rights);
  render(
    <MemoryRouter>
      <ContactDirectoryPage embedded />
    </MemoryRouter>
  );
  await screen.findByText('Asha');
  expect(screen.getByText('18-12-2026')).toBeTruthy(); // Added On, India time
  const shown = [...document.querySelectorAll('tbody button')].map((b) => b.getAttribute('aria-label'));
  expect(shown).toEqual(buttons);
  document.querySelector('[aria-label="Actions: Asha"]')?.click();
  if (menu.length) await screen.findByRole('menu');
  expect(screen.queryAllByRole('menuitem').map((item) => item.textContent)).toEqual(menu);
});
