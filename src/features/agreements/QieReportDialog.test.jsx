import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QieReportDialog from './QieReportDialog.jsx';

const mockApi = vi.fn();
const mockAuthState = {
  user: { id: 'u1', email: 'editor@tylo.local', systemRole: 'User', permissions: ['agreements:write'], roles: [{ name: 'Editor' }] },
  isAdmin: () => false,
  isSuperAdmin: () => false,
};

vi.mock('../../shared/api.js', () => ({
  api: (...args) => mockApi(...args),
}));

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => mockAuthState,
}));

const REVIEW_REQUIRED_REPORT = {
  _id: 'qie-1',
  status: 'hr_review',
  indicator: 'amber',
  storedPath: '/uploads/contacts/cert.pdf',
  originalName: 'cert.pdf',
  credentialVerification: {
    passed: false,
    identityCheck: { status: 'inconclusive', code: 'CANDIDATE_NAME_NOT_EXTRACTED' },
    documentAuthenticity: { status: 'clear' },
    authoritativeVerification: { status: 'not_checked' },
  },
  risk: {
    assessmentOutcome: 'review_required',
    score: 40,
    level: 'medium',
  },
  forensic: { findings: [], authenticityScore: 92 },
  extracted: { sourceFileName: 'cert.pdf' },
  ocr: { accuracyScore: 45 },
  hrDecision: {},
  history: [],
};

describe('QieReportDialog Admin approval for Review Required documents', () => {
  beforeEach(() => {
    mockApi.mockReset();
    mockAuthState.user = {
      id: 'u1',
      email: 'editor@tylo.local',
      systemRole: 'User',
      permissions: ['agreements:write'],
      roles: [{ name: 'Editor' }],
    };
    mockAuthState.isAdmin = () => false;
    mockAuthState.isSuperAdmin = () => false;
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps Approve disabled on Review Required document for non-Admin users', async () => {
    mockApi.mockResolvedValueOnce({ data: REVIEW_REQUIRED_REPORT });

    render(<QieReportDialog open verificationId="qie-1" canReview />);

    const approveBtn = await screen.findByRole('button', { name: 'Approve' });
    expect(approveBtn.disabled).toBe(true);
    expect(screen.getByText('Needs a quick check')).toBeTruthy();
  });

  it('enables Approve and submits hr-decision approve when user has Admin role on Review Required document', async () => {
    const user = userEvent.setup();
    mockAuthState.user = {
      id: 'u-admin',
      email: 'admin@tylo.local',
      systemRole: 'Admin',
      permissions: ['*'],
      roles: [{ name: 'Admin' }],
    };
    mockAuthState.isAdmin = () => true;

    const approvedReport = {
      ...REVIEW_REQUIRED_REPORT,
      status: 'verified',
      indicator: 'green',
      hrDecision: { action: 'approve', adminOverride: true, notes: 'Checked visually' },
    };

    mockApi
      .mockResolvedValueOnce({ data: REVIEW_REQUIRED_REPORT })
      .mockResolvedValueOnce({ data: approvedReport });

    const onUpdated = vi.fn();
    render(<QieReportDialog open verificationId="qie-1" canReview onUpdated={onUpdated} />);

    const approveBtn = await screen.findByRole('button', { name: 'Approve' });
    expect(approveBtn.disabled).toBe(false);

    await user.type(screen.getByLabelText('Decision notes'), 'Checked visually');
    await user.click(approveBtn);

    await waitFor(() => {
      expect(mockApi).toHaveBeenCalledWith('/qie/verifications/qie-1/hr-decision', {
        method: 'POST',
        body: { action: 'approve', notes: 'Checked visually' },
      });
      expect(onUpdated).toHaveBeenCalledWith(approvedReport);
    });
  });

  it('keeps Approve disabled even for Admin when assessmentOutcome is high_risk and credential failed', async () => {
    mockAuthState.isAdmin = () => true;
    mockAuthState.user = { id: 'u-admin', systemRole: 'Admin', permissions: ['*'], roles: [{ name: 'Admin' }] };

    mockApi.mockResolvedValueOnce({
      data: {
        ...REVIEW_REQUIRED_REPORT,
        status: 'discrepancy',
        indicator: 'red',
        risk: { assessmentOutcome: 'high_risk', score: 85, level: 'high' },
      },
    });

    render(<QieReportDialog open verificationId="qie-1" canReview />);

    const approveBtn = await screen.findByRole('button', { name: 'Approve' });
    expect(approveBtn.disabled).toBe(true);
  });
});
