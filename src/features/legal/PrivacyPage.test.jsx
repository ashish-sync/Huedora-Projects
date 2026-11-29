import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PrivacyPage from './PrivacyPage.jsx';

describe('PrivacyPage', () => {
  it('renders public privacy content without certification claims', () => {
    render(
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Tylo Care/i })).toBeTruthy();
    expect(screen.getByText(/Digital Personal Data Protection Act/i)).toBeTruthy();
    expect(
      screen.getAllByText((_, el) => el?.tagName === 'P' && /does\s+not\s+claim/i.test(el.textContent || '')).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/ISO 27001 certified/i)).toBeNull();
    expect(screen.getAllByRole('link', { name: /Support/i }).length).toBeGreaterThan(0);
  });
});
