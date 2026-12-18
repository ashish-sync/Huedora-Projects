import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ClientOneDeviceBooking, { formFromRebookSeed } from './ClientOneDeviceBooking.jsx';

vi.mock('./clientOneApi.js', () => ({
  clientOneApi: {
    deviceBookingRequirements: vi.fn(async () => []),
    deviceBookingNotice: vi.fn(async () => ({ bookingNotice: 'Minimum 18 working hours', bookingNoticeHours: 18 })),
    deviceBookingCalendar: vi.fn(async () => ({ days: [] })),
    deviceBookingCreateHold: vi.fn(),
    deviceBookingConfirmHold: vi.fn(),
    deviceBookingReleaseHold: vi.fn(),
    geoCities: vi.fn(async () => []),
    geoPinLookup: vi.fn(async () => ({ resolved: null })),
  },
}));

describe('formFromRebookSeed', () => {
  it('copies clinic and place details without schedule', () => {
    const form = formFromRebookSeed({
      campId: '26-12-0042',
      campDate: '2026-12-01',
      startTime: '09:00',
      endTime: '13:00',
      doctorName: 'Dr Mehta',
      doctorCode: 'DOC-9',
      speciality: 'Cardiologist',
      campAddress: '12 Clinic Road',
      pincode: '400001',
      city: 'Mumbai',
      cityId: 'city-1',
      state: 'Maharashtra',
      stateId: 'st-1',
      district: 'Mumbai',
      districtId: 'dist-1',
      zone: 'West',
      hq: 'Mumbai HQ',
      expectedPatients: 40,
      remarks: 'Follow-up',
      contactPersonLevel: 'MR',
      fieldPersonName: 'Asha',
      fieldPersonPhone: '9876543210',
      contactPersons: [{ level: 'MR', name: 'Asha', phone: '9876543210' }],
    });
    expect(form.doctorName).toBe('Dr Mehta');
    expect(form.doctorCode).toBe('DOC-9');
    expect(form.cityId).toBe('city-1');
    expect(form.hq).toBe('Mumbai HQ');
    expect(form.expectedPatients).toBe('40');
    expect(form.contactPersons[0].phone).toBe('9876543210');
    expect(form).not.toHaveProperty('campDate');
  });
});

describe('ClientOneDeviceBooking rebook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prefills from rebookSeed and asks for a new date', async () => {
    const onRebookConsumed = vi.fn();
    render(
      <ClientOneDeviceBooking
        canBookCamps
        rebookSeed={{
          _id: 'camp-2',
          campId: '26-12-0042',
          doctorName: 'Dr Mehta',
          doctorCode: 'DOC-9',
          speciality: 'Cardiologist',
          campAddress: '12 Clinic Road',
          pincode: '400001',
          city: 'Mumbai',
          cityId: 'city-1',
          state: 'Maharashtra',
          stateId: 'st-1',
          hq: 'Mumbai HQ',
          expectedPatients: 40,
          remarks: 'Follow-up',
          contactPersons: [{ level: 'MR', name: 'Asha', phone: '9876543210' }],
        }}
        onRebookConsumed={onRebookConsumed}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toMatch(/Rebooking from 26-12-0042/);
    });
    expect(screen.getByDisplayValue('Dr Mehta')).toBeTruthy();
    expect(screen.getByDisplayValue('DOC-9')).toBeTruthy();
    expect(screen.getByDisplayValue('12 Clinic Road')).toBeTruthy();
    expect(onRebookConsumed).toHaveBeenCalled();
  });
});
