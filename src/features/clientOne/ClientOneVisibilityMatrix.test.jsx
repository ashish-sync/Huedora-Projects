import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ClientOneVisibilityMatrix, {
  mergeModuleVisibility,
  DEFAULT_VISIBILITY_MODULES,
} from './ClientOneVisibilityMatrix.jsx';

vi.mock('./clientOneApi.js', () => ({
  clientOneApi: {
    getModuleVisibility: vi.fn(),
    updateModuleVisibility: vi.fn(),
  },
}));

import { clientOneApi } from './clientOneApi.js';

describe('mergeModuleVisibility', () => {
  it('defaults all modules on and preserves false flags', () => {
    const merged = mergeModuleVisibility({
      territory: { booking: false, deviceBooking: false, dashboard: false },
    });
    expect(merged.zonal.dashboard).toBe(true);
    expect(merged.territory.deviceBooking).toBe(false);
    expect(merged.territory.dashboard).toBe(false);
    expect(merged.territory.campTracker).toBe(true);
    expect(DEFAULT_VISIBILITY_MODULES.length).toBeGreaterThan(4);
  });
});

describe('ClientOneVisibilityMatrix', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clientOneApi.getModuleVisibility.mockResolvedValue({
      moduleVisibility: {
        zonal: { dashboard: true, deviceBooking: true },
        regional: { dashboard: true, deviceBooking: false },
        area: { dashboard: true, deviceBooking: false },
        territory: { dashboard: false, deviceBooking: false },
      },
      modules: [
        { key: 'dashboard', label: 'Operations Overview' },
        { key: 'deviceBooking', label: 'Booking' },
      ],
      capabilities: { canEdit: true, canManage: true, role: 'ho' },
    });
    clientOneApi.updateModuleVisibility.mockResolvedValue({
      moduleVisibility: {
        zonal: { dashboard: true, deviceBooking: true },
        regional: { dashboard: true, deviceBooking: true },
        area: { dashboard: true, deviceBooking: false },
        territory: { dashboard: false, deviceBooking: false },
      },
      modules: [
        { key: 'dashboard', label: 'Operations Overview' },
        { key: 'deviceBooking', label: 'Booking' },
      ],
      capabilities: { canEdit: true, canManage: true, role: 'ho' },
    });
  });

  it('renders hierarchy rows and module columns', async () => {
    render(<ClientOneVisibilityMatrix />);
    await waitFor(() => {
      expect(screen.getByRole('columnheader', { name: /Operations/i })).toBeTruthy();
    });
    expect(screen.getByRole('rowheader', { name: /Zonal/i })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: /Territory/i })).toBeTruthy();
    expect(document.getElementById('c1-vis-regional-deviceBooking')).toBeTruthy();
  });

  it('saves toggled cells', async () => {
    render(<ClientOneVisibilityMatrix />);
    await waitFor(() => {
      expect(document.getElementById('c1-vis-regional-deviceBooking')).toBeTruthy();
    });
    const booking = document.getElementById('c1-vis-regional-deviceBooking');
    expect(booking.checked).toBe(false);
    fireEvent.click(booking);
    expect(booking.checked).toBe(true);
    const saveBtn = screen.getAllByRole('button', { name: 'Save' })[0];
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(clientOneApi.updateModuleVisibility).toHaveBeenCalledTimes(1);
    });
    const payload = clientOneApi.updateModuleVisibility.mock.calls[0][0];
    expect(payload.regional.deviceBooking).toBe(true);
  });
});
