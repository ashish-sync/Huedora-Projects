import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClientOneClinicInsights from './ClientOneClinicInsights.jsx';

vi.mock('./clientOneApi.js', () => ({
  clientOneApi: {
    clinicInsightsToday: vi.fn(),
  },
}));

import { clientOneApi } from './clientOneApi.js';

describe('ClientOneClinicInsights', () => {
  beforeEach(() => {
    clientOneApi.clinicInsightsToday.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders summary cards and clinic rows for programme scope', async () => {
    clientOneApi.clinicInsightsToday.mockResolvedValue({
      date: '2026-12-09',
      scope: { mode: 'programme' },
      summary: {
        total: 2,
        selfiesUploaded: 1,
        awaitingUpload: 1,
        attentionRequired: 1,
      },
      rows: [
        {
          campId: 'CAMP-100',
          city: 'Patna',
          state: 'Bihar',
          division: 'Diagnostics',
          hcwName: 'Asha',
          hcwCategory: 'Nurse',
          scheduledStartTime: '10:00',
          selfieStatus: 'uploaded',
          selfieUploadedAt: '2026-12-09T04:35:00.000Z',
          locationStatus: 'matched',
          distanceMeters: 40,
          attendanceStatus: 'on_time',
          attendanceLabel: 'On Time',
          attentionRequired: false,
          inTimeSelfieUrl: '',
          exceptions: [],
        },
        {
          campId: 'CAMP-101',
          city: 'Gaya',
          state: 'Bihar',
          division: 'Diagnostics',
          hcwName: 'Ravi',
          scheduledStartTime: '11:30',
          selfieStatus: 'missing',
          locationStatus: 'pending',
          attendanceStatus: 'investigate',
          attendanceLabel: 'Investigate',
          attentionRequired: true,
          inTimeSelfieUrl: '',
          exceptions: [{ code: 'missing_in_selfie', label: 'Missing In Selfie' }],
        },
      ],
    });

    render(<ClientOneClinicInsights />);

    expect(await screen.findByRole('heading', { name: 'Clinic Insights' })).toBeTruthy();
    expect(screen.getByText('Today’s clinics')).toBeTruthy();
    expect(screen.getByText('Showing all clinics in your programme', { exact: false })).toBeTruthy();
    expect(screen.getByText('CAMP-100')).toBeTruthy();
    expect(screen.getByText('CAMP-101')).toBeTruthy();
    expect(screen.getAllByText('Investigate').length).toBeGreaterThan(0);
  });

  it('shows organogram scope copy for raised_by mode', async () => {
    clientOneApi.clinicInsightsToday.mockResolvedValue({
      date: '2026-12-09',
      scope: { mode: 'raised_by', memberCount: 3 },
      summary: { total: 0, selfiesUploaded: 0, awaitingUpload: 0, attentionRequired: 0 },
      rows: [],
    });

    render(<ClientOneClinicInsights />);

    await waitFor(() => {
      expect(screen.getByText(/raised by you and your team/i)).toBeTruthy();
    });
    expect(screen.getByText(/No clinics in today’s monitoring view/i)).toBeTruthy();
  });

  it('applies city filter on submit', async () => {
    const user = userEvent.setup();
    clientOneApi.clinicInsightsToday.mockResolvedValue({
      date: '2026-12-09',
      scope: { mode: 'programme' },
      summary: { total: 0, selfiesUploaded: 0, awaitingUpload: 0, attentionRequired: 0 },
      rows: [],
    });

    render(<ClientOneClinicInsights />);
    await screen.findByRole('heading', { name: 'Clinic Insights' });

    await user.type(screen.getByLabelText('Filter by city'), 'Patna');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(clientOneApi.clinicInsightsToday).toHaveBeenCalledWith(
        expect.objectContaining({ city: 'Patna' }),
      );
    });
  });
});
