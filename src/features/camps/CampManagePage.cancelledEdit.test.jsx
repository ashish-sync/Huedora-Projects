import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CampsPage from './CampManagePage.jsx';

vi.mock('./useCampOpsAuth.js', () => ({
  useAuth: () => ({
    hasPermission: () => true,
    isSuperAdmin: () => false,
    isPaymentConfirmedAdmin: () => false,
    canApproveCamps: () => true,
    canRejectCamps: () => true,
    canDeleteRecords: () => false,
    canConfirmPayment: () => true,
    canHoldPayment: () => false,
    canUnholdPayment: () => false,
    canSubmitToFinance: () => true,
    // Users cannot full-edit cancelled camps — Other Payouts Edit must still surface.
    canEditCampRecord: (camp) => String(camp?.status || '') !== 'cancelled',
  }),
}));

vi.mock('./CampWorkingStageContext.jsx', () => ({
  CampWorkingStageProvider: ({ children }) => children,
  useCampWorkingStage: () => ({
    workingStage: 'execution',
    workingStageMeta: { id: 'execution', label: 'Camp Execution', short: 'Execution' },
    setWorkingStage: vi.fn(),
  }),
}));

vi.mock('./campOpsApi.js', () => ({
  campApi: {
    list: vi.fn().mockResolvedValue({
      data: {
        data: [{
          _id: 'existing-cancelled-1',
          campId: '26-11-0003',
          clientName: 'Legacy Brand',
          doctorName: 'Dr. Legacy',
          status: 'cancelled',
          // Existing cancelled camps were often left on execution lifecycle.
          lifecycleStage: 'execution',
          assignmentStatus: 'Assigned',
          executionStatus: 'Cancelled by Tylo',
          cancelledBy: 'khw',
          assignmentRefusalReason: 'Cancelled by Tylo',
          campDate: '2026-11-15',
          startTime: '09:00',
          endTime: '12:00',
          paymentSubmitStatus: '',
        }],
        pagination: { page: 1, totalPages: 1, total: 1 },
      },
    }),
    bulkAction: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    execute: vi.fn(),
  },
}));

vi.mock('../../shared/api.js', () => ({
  api: vi.fn().mockResolvedValue({ data: [] }),
}));

describe('CampManagePage existing cancelled Edit on Execution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Edit Other Payouts for an existing cancelled camp on Execution stage', async () => {
    render(
      <MemoryRouter initialEntries={['/camp-one/manage?stage=execution&status=cancelled_by_tylo']}>
        <Routes>
          <Route path="/camp-one/manage" element={<CampsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Legacy Brand')).toBeTruthy();
    expect(screen.getByLabelText(/^Edit Other Payouts/)).toBeTruthy();
  });
});
