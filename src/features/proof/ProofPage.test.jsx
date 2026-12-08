import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProofPage from './ProofPage.jsx';
import { proofApi } from './proofApi.js';

vi.mock('./proofApi.js', () => ({
  proofApi: {
    verify: vi.fn(),
  },
}));

function renderProof(initial = '/proof') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/proof" element={<ProofPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function certificateIdInput() {
  return screen.getByRole('textbox', { name: /Certificate ID/i });
}

function recipientNameInput() {
  return screen.getByRole('textbox', { name: /Recipient Name/i });
}

describe('ProofPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    proofApi.verify.mockReset();
  });

  it('prefills Certificate ID from the QR query string', () => {
    renderProof('/proof?id=TC-TRAIN-2026-00487');
    expect(certificateIdInput().value).toBe('TC-TRAIN-2026-00487');
  });

  it('shows Verified details on a successful match', async () => {
    proofApi.verify.mockResolvedValue({
      outcome: 'verified',
      certificateId: 'TC-TRAIN-2026-00487',
      recipientName: 'Sapna Nova',
      program: 'Basic Nutrition',
      issuedAt: '03-12-2026',
      documentType: 'TYLO Training Certificate',
    });

    renderProof();
    fireEvent.change(certificateIdInput(), {
      target: { value: 'TC-TRAIN-2026-00487' },
    });
    fireEvent.change(recipientNameInput(), {
      target: { value: 'Sapna Nova' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify certificate' }));

    await waitFor(() => {
      expect(screen.getByText('Verified')).toBeTruthy();
    });
    expect(screen.getByText('Sapna Nova')).toBeTruthy();
    expect(screen.getByText('Basic Nutrition')).toBeTruthy();
  });

  it('shows Unable to Verify without leaking a reason', async () => {
    proofApi.verify.mockResolvedValue({ outcome: 'unable_to_verify' });

    renderProof();
    fireEvent.change(certificateIdInput(), {
      target: { value: 'TC-TRAIN-2026-00487' },
    });
    fireEvent.change(recipientNameInput(), {
      target: { value: 'Wrong Name' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify certificate' }));

    await waitFor(() => {
      expect(screen.getByText('Unable to Verify')).toBeTruthy();
    });
  });
});
