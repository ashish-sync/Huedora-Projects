import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SupportPage from './SupportPage.jsx';

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({ user: null, loading: false }),
}));

vi.mock('./supportApi.js', () => ({
  supportApi: {
    meta: vi.fn(async () => ({
      categories: [
        { id: 'general', label: 'General enquiry', accountSpecific: false },
        { id: 'account_data', label: 'Account-specific', accountSpecific: true },
      ],
      modules: [{ id: 'general', label: 'General / not sure' }],
      supportEmail: 'support@tylo.systems',
    })),
    submit: vi.fn(),
    lookupTicket: vi.fn(),
  },
}));

describe('SupportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders support form and ticket lookup for anonymous users', async () => {
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Support' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Tylo Care/i })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByLabelText(/Category/i)).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: /Submit request/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Check status/i })).toBeTruthy();
    expect(screen.getByText(/support@tylo\.systems/i)).toBeTruthy();
  });
});
