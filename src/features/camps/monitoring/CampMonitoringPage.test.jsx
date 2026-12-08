import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CampMonitoringPage from './CampMonitoringPage.jsx';

const todayMock = vi.fn();

vi.mock('../campOpsApi.js', () => ({
  monitoringApi: {
    today: (...args) => todayMock(...args),
  },
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <CampMonitoringPage />
    </MemoryRouter>,
  );
}

describe('CampMonitoringPage', () => {
  beforeEach(() => {
    todayMock.mockReset();
    todayMock.mockResolvedValue({
      data: {
        data: {
          date: '2026-12-07',
          summary: { total: 1, selfiesUploaded: 1, awaitingUpload: 0, attentionRequired: 1 },
          rows: [
            {
              _id: 'c1',
              campId: '26-12-0001',
              clientName: 'Acme',
              programName: 'Demo Screening Program',
              division: 'Screening',
              clientCode: 'ACME',
              city: 'Mumbai',
              hcwName: 'Anita',
              hcwCategory: 'Dietician',
              scheduledStartTime: '10:00',
              selfieUploadedAt: '2026-12-07T04:32:00.000Z',
              locationStatus: 'matched',
              locationLabel: 'Matched · 40 m',
              distanceMeters: 40,
              attendanceStatus: 'on_time',
              attendanceLabel: 'On Time',
              selfieStatus: 'uploaded',
              inTimeSelfieUrl: '',
              attentionRequired: false,
              exceptions: [],
            },
          ],
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders camp-wise monitoring table', async () => {
    renderPage();
    expect(await screen.findByText('Camp-wise Monitoring')).toBeTruthy();
    expect(screen.getByRole('link', { name: '26-12-0001' }).getAttribute('href')).toBe('/camp-one/manage/c1/edit');
    expect(screen.getByText('Division / Client Code')).toBeTruthy();
    expect(screen.getByText('Screening')).toBeTruthy();
    expect(screen.getByText('ACME')).toBeTruthy();
    expect(screen.getByText('Anita')).toBeTruthy();
    expect(screen.getByText('Matched (40 m)')).toBeTruthy();
    expect(screen.queryByText('Attention Required')).toBeNull();
  });

  it('applies filter query params when Apply is clicked', async () => {
    renderPage();
    await screen.findByText('26-12-0001');

    fireEvent.change(screen.getByLabelText('Filter by client'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Filter by division or client code'), { target: { value: 'Demo' } });
    fireEvent.change(screen.getByLabelText('Filter by attendance'), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(todayMock).toHaveBeenCalledWith(
        expect.objectContaining({ client: 'Acme', programme: 'Demo', attendance: 'late' }),
      );
    });
  });
});
