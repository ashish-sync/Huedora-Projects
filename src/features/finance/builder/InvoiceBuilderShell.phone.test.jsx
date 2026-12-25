import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import InvoiceBuilderShell from './InvoiceBuilderShell.jsx';

vi.mock('../../../shared/auth.jsx', () => ({
  useAuth: () => ({
    user: { role: 'admin' },
    can: () => true,
    isAdmin: () => true,
  }),
}));

vi.mock('../../notifications/WatchFollowButton.jsx', () => ({
  default: () => null,
}));

vi.mock('./CorrectDocumentNumberModal.jsx', () => ({
  default: () => null,
}));

vi.mock('../documentGenerator/usePreviewScale.js', () => ({
  usePreviewScale: () => ({
    wrapRef: { current: null },
    scale: 1,
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    resetZoom: vi.fn(),
    fitToWidth: vi.fn(),
    pagePx: { w: 100, h: 100 },
  }),
}));

function renderShell(overrides = {}) {
  render(
    <MemoryRouter>
      <InvoiceBuilderShell
        docTypeLabel="Tax Invoice"
        docNumber="TCIN2600001"
        status="Draft"
        docId="doc-1"
        panelOpen={false}
        onTogglePanel={vi.fn()}
        onCancel={vi.fn()}
        shortcutsOpen={false}
        onShortcutsClose={vi.fn()}
        {...overrides}
      >
        {() => <input aria-label="Legal Name" />}
      </InvoiceBuilderShell>
    </MemoryRouter>,
  );
}

function setPhone(matches) {
  window.matchMedia = () => ({ matches, addEventListener: () => {}, removeEventListener: () => {} });
}

const canvas = () => document.querySelector('.ib-canvas');

describe('InvoiceBuilderShell on phones', () => {
  const original = window.matchMedia;
  afterEach(() => {
    cleanup();
    window.matchMedia = original;
  });

  it('starts on the form and keeps what was typed when the page is shown', async () => {
    setPhone(true);
    const user = userEvent.setup();
    renderShell();

    expect(canvas().classList.contains('ib-canvas--form')).toBe(true);
    expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull();
    await user.type(screen.getByLabelText('Legal Name'), 'Demo Pharma');

    await user.click(screen.getByRole('button', { name: 'Page' }));
    expect(canvas().classList.contains('ib-canvas--form')).toBe(false);
    expect(screen.getByRole('group', { name: 'Zoom' })).toBeTruthy();
    expect(screen.getByLabelText('Legal Name').value).toBe('Demo Pharma');
  });

  it('shows only the page on larger screens', () => {
    setPhone(false);
    renderShell();

    expect(canvas().classList.contains('ib-canvas--form')).toBe(false);
    expect(screen.queryByRole('group', { name: 'Document view' })).toBeNull();
  });
});
