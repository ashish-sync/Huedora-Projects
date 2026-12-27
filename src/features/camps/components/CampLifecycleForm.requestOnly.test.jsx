import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CampLifecycleForm } from './CampLifecycleForm.jsx';
import { emptyLifecycleForm } from '../constants/campLifecycle.js';

vi.mock('./CampLocationFields.jsx', () => ({
  default: ({ pinAndCityOnly }) => (
    <div data-testid="location-fields" data-pin-city-only={String(Boolean(pinAndCityOnly))}>
      <div className="camp-request-pair-row full">
        <label>PIN Code<input placeholder="6-digit PIN" /></label>
        <label>City<input placeholder="Select city" /></label>
      </div>
    </div>
  ),
}));
vi.mock('./CampAddressField.jsx', () => ({ default: () => <div data-testid="address-field" /> }));
vi.mock('./CampNameSelect', () => ({
  CampNameSelect: ({ value, disabled }) => (
    <select aria-label="Method" value={value} disabled={disabled} readOnly>
      <option value={value}>{value}</option>
    </select>
  ),
}));
vi.mock('./CampAssignmentStage.jsx', () => ({
  CampAssignmentStage: () => <div data-testid="assignment-stage" />,
}));
vi.mock('../../../shared/usePicklistOptions.js', () => ({
  usePicklistOptions: () => ({ options: [] }),
}));
vi.mock('../campOpsApi.js', () => ({
  campApi: {
    consumableOptions: vi.fn().mockResolvedValue({ data: { data: [] } }),
    consumablesForCamp: vi.fn().mockResolvedValue({ data: { data: [] } }),
  },
}));

afterEach(() => {
  cleanup();
});

describe('CampLifecycleForm program request mode', () => {
  it('hides the lifecycle stepper and program identity fields', () => {
    const form = {
      ...emptyLifecycleForm(),
      source: 'program_form',
      clientId: 'client-1',
      clientName: 'Acme Health',
      campaignType: 'Viva BMD',
      campaignName: 'BMD',
    };

    render(
      <CampLifecycleForm
        form={form}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="request"
        onStageChange={vi.fn()}
        campStatus="pending_review"
        divisionOptions={['Viva BMD']}
        campNameOptions={['BMD']}
        reachedLifecycleStage="request"
        requestOnly
        lockProgramFields
      />,
    );

    expect(screen.queryByText('Request Stage')).toBeNull();
    expect(screen.queryByText('Resource Assignment')).toBeNull();
    expect(screen.queryByText('Source of Request')).toBeNull();
    expect(screen.queryByText('Client Name')).toBeNull();
    expect(screen.queryByText('Division / Therapy')).toBeNull();
    expect(screen.queryByText('Method')).toBeNull();
    expect(screen.queryByText('Request Date')).toBeNull();
    expect(screen.queryByText('Camp Duration')).toBeNull();
    expect(screen.queryByText('Camp Slot')).toBeNull();
    expect(screen.getByText('Doctor Name').compareDocumentPosition(screen.getByText('Camp Date'))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Camp Date')).toBeTruthy();
    expect(screen.getByText('Start Time')).toBeTruthy();
    expect(screen.getByText('End Time')).toBeTruthy();
    expect(screen.queryByText('Camp Start Time')).toBeNull();
    expect(screen.queryByText('Camp End Time')).toBeNull();
    const locationFields = screen.getByTestId('location-fields');
    expect(locationFields).toBeTruthy();
    expect(locationFields.getAttribute('data-pin-city-only')).toBe('true');

    const order = [
      'Doctor Name',
      'Legacy Code',
      'Specialty',
      'Camp Date',
      'Start Time',
      'End Time',
      'Camp / Clinic Address',
      'PIN Code',
      'City',
      'Contact Person Level',
      'Contact Person Name',
      'Contact Person Number',
      'HQ (Headquarter)',
      'Expected Patients',
      'Remarks',
    ];
    const positions = order.map((label) => screen.getByText(label, { exact: false }));
    for (let i = 0; i < positions.length - 1; i += 1) {
      expect(
        positions[i].compareDocumentPosition(positions[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }

    const pairLabels = (left, right) => {
      const row = screen.getByText(left, { exact: false }).closest('.camp-request-pair-row');
      expect(row).toBeTruthy();
      expect(row.contains(screen.getByText(right, { exact: false }))).toBe(true);
    };
    pairLabels('Doctor Name', 'Legacy Code');
    pairLabels('Specialty', 'Camp Date');
    pairLabels('Start Time', 'End Time');
    pairLabels('PIN Code', 'City');
    pairLabels('Contact Person Level', 'Contact Person Name');
    pairLabels('Contact Person Number', 'HQ (Headquarter)');
    pairLabels('Expected Patients', 'Remarks');
  });
});

describe('CampLifecycleForm start time nobody gave', () => {
  const show = (form, props = {}) => {
    const updateField = vi.fn();
    render(
      <CampLifecycleForm
        form={{ ...emptyLifecycleForm(), clientId: 'client-1', ...form }}
        updateField={updateField}
        updateFields={vi.fn()}
        activeStage="request"
        onStageChange={vi.fn()}
        campStatus="pending_review"
        divisionOptions={['Viva BMD']}
        campNameOptions={['BMD']}
        reachedLifecycleStage="request"
        {...props}
      />,
    );
    return updateField;
  };

  it('says so, and lets staff confirm the filled-in time', () => {
    const updateField = show({ startTime: '09:00', endTime: '12:00', startTimeMissing: true });
    expect(screen.getByText(/No start time was given for this camp/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm 09:00 AM' }));
    expect(updateField).toHaveBeenCalledWith('startTimeMissing', false);
  });

  it('asks for the camp date when it could not be read', () => {
    const updateField = show({ campDate: '2027-01-15', campDateUnconfirmed: true });
    expect(screen.getByText(/The camp date could not be read/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Confirm 15/ }));
    expect(updateField).toHaveBeenCalledWith('campDateUnconfirmed', false);
  });

  it('says nothing when the time was given', () => {
    show({ startTime: '09:00', endTime: '12:00' });
    expect(screen.queryByText(/No start time was given/)).toBeNull();
  });
});
