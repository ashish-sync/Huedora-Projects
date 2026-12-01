import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CampRecoveryPage from './CampRecoveryPage.jsx';

const recoveryPanelMock = vi.fn(() => <div data-testid="recovery-panel">Recovery panel</div>);

vi.mock('./components/CampRecoveryPanel.jsx', () => ({
  CampRecoveryPanel: (props) => recoveryPanelMock(props),
}));

vi.mock('./useCampOpsAuth.js', () => ({
  useCampOpsAuth: () => ({
    canRecoverCamps: () => true,
    isPaymentConfirmedAdmin: () => true,
    isStrictAdmin: () => false,
  }),
}));

describe('CampRecoveryPage', () => {
  afterEach(() => {
    cleanup();
    recoveryPanelMock.mockClear();
  });

  it('renders standalone recovery panel for admins', () => {
    render(
      <MemoryRouter>
        <CampRecoveryPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('recovery-panel')).toBeTruthy();
    expect(recoveryPanelMock).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true, standalone: true }),
    );
  });
});
