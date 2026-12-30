import { useCallback, useState } from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CampLifecycleForm } from './CampLifecycleForm.jsx';
import { emptyLifecycleForm, EXECUTION_STATUS } from '../constants/campLifecycle.js';

vi.mock('./CampLocationFields.jsx', () => ({ default: () => <div data-testid="location-fields" /> }));
vi.mock('./CampAddressField.jsx', () => ({ default: () => <div data-testid="address-field" /> }));
vi.mock('./CampAssignmentStage.jsx', () => ({
  CampAssignmentStage: () => <div data-testid="assignment-stage" />,
}));
vi.mock('../../../shared/usePicklistOptions.js', () => ({
  usePicklistOptions: () => ({ options: [] }),
}));
vi.mock('../campOpsApi.js', () => ({
  campApi: {
    consumableOptions: vi.fn().mockResolvedValue({
      data: { data: [{ id: 'p1', name: 'Test Strip', unit: 'Strip', uomId: 'u1' }] },
    }),
    consumablesForCamp: vi.fn().mockResolvedValue({ data: { data: [] } }),
    consentSummary: vi.fn().mockResolvedValue({ data: { data: { enabled: false, campConsent: null, patients: {} } } }),
  },
}));

function renderExecutionForm(overrides = {}, formProps = {}) {
  const form = {
    ...emptyLifecycleForm(),
    campDate: '2099-08-01',
    startTime: '09:00',
    endTime: '12:00',
    durationHours: 3,
    lifecycleStage: 'execution',
    executionStatus: EXECUTION_STATUS.CAMP_SCHEDULED,
    consumablesUsed: [],
    ...overrides,
  };

  return render(
    <CampLifecycleForm
      form={form}
      updateField={vi.fn()}
      updateFields={vi.fn()}
      activeStage="execution"
      onStageChange={vi.fn()}
      campStatus="approved"
      reachedLifecycleStage="execution"
      campId="camp-1"
      onUploadDocuments={vi.fn()}
      {...formProps}
    />,
  );
}

describe('CampLifecycleForm execution stage', () => {
  afterEach(() => cleanup());

  it('shows assignment note when present', () => {
    renderExecutionForm({ assignmentNote: 'Bring extra strips' });
    expect(screen.getByText('Assignment note')).toBeTruthy();
    expect(screen.getByText('Bring extra strips')).toBeTruthy();
  });

  it('offers Cancelled by Tylo/Client on Execution Status and notifies on pick', async () => {
    const onExecutionCancellationPick = vi.fn();
    renderExecutionForm(
      {},
      { isAdmin: true, canCancelExecution: true, onExecutionCancellationPick },
    );
    const status = screen.getByLabelText('Execution Status');
    expect(status.querySelector('option[value="Cancelled by Tylo"]')).toBeTruthy();
    expect(status.querySelector('option[value="Cancelled by Client"]')).toBeTruthy();
    await userEvent.selectOptions(status, 'Cancelled by Tylo');
    expect(onExecutionCancellationPick).toHaveBeenCalledWith(
      'Cancelled by Tylo',
      expect.any(String),
    );
  });

  it('renders execution fields with consumables section', async () => {
    renderExecutionForm();
    expect(screen.getByDisplayValue('Planned')).toBeTruthy();
    expect(screen.queryByText('Assignment note')).toBeNull();
    expect(screen.getByText('Chargeable Status')).toBeTruthy();
    expect(screen.getByText('Any Escalation?')).toBeTruthy();
    expect(screen.getByText('In Time')).toBeTruthy();
    expect(screen.getByText('Travelled Kms (Round Trip)')).toBeTruthy();
    expect(screen.getByText('Execution Documents')).toBeTruthy();
    expect(screen.getByText('Doctor Form (DF)')).toBeTruthy();
    expect(screen.getByText('Patient Form (PF)')).toBeTruthy();
    expect(screen.getByText('GPS Selfie (GS)')).toBeTruthy();
    expect(screen.getByText('GPS Selfie Out (GO)')).toBeTruthy();
    expect(screen.getByText('GPS Selfie Out (GO)').closest('.camp-execution-doc-row').textContent).toMatch(/Optional/);
    expect(screen.getByText('GPS Selfie (GS)').closest('.camp-execution-doc-row').textContent).toMatch(/Required/);
    expect(screen.getByPlaceholderText('Other document type')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Upload' }).length).toBe(5);
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('renders execution panel when active stage uses lifecycle label', async () => {
    renderExecutionForm();
    cleanup();
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2099-08-01',
          startTime: '09:00',
          endTime: '12:00',
          lifecycleStage: 'execution',
          executionStatus: EXECUTION_STATUS.CAMP_SCHEDULED,
          consumablesUsed: [],
        }}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="Camp Execution"
        onStageChange={vi.fn()}
        campStatus="approved"
        reachedLifecycleStage="execution"
        campId="camp-1"
        onUploadDocuments={vi.fn()}
      />,
    );
    expect(screen.getByText('Chargeable Status')).toBeTruthy();
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('lets Admin edit Execution Status after Finance', async () => {
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2099-08-01',
          startTime: '09:00',
          endTime: '12:00',
          lifecycleStage: 'financial',
          executionStatus: EXECUTION_STATUS.CAMP_COMPLETED,
          submittedToFinanceAt: '2026-10-01T00:00:00.000Z',
          consumablesUsed: [],
        }}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="execution"
        onStageChange={vi.fn()}
        campStatus="executed"
        reachedLifecycleStage="financial"
        campId="camp-1"
        onUploadDocuments={vi.fn()}
        isAdmin
        stageReadOnly={{ execution: false }}
      />,
    );
    const status = screen.getByLabelText('Execution Status');
    expect(status).toBeTruthy();
    expect(status.disabled).toBe(false);
    expect(status.value).toBe(EXECUTION_STATUS.MARKED_EXECUTED);
    expect(screen.getByText(/after Finance/i)).toBeTruthy();
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('recomputes Extra hours on an existing camp from the Client Master snapshot', async () => {
    renderExecutionForm({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      extraHours: 3,
      clientMasterCampDuration: '4:00',
    });
    expect(screen.getByLabelText('Total Hours').value).toBe('06:00');
    expect(screen.getByLabelText('Extra hours').value).toBe('02:00');
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('shows Extra hours as Total Hours minus Program Configuration camp duration', async () => {
    renderExecutionForm(
      { inTime: '09:00', outTime: '15:00', durationHours: 3 },
      {
        clientMasterRecords: [{
          campDuration: '4:00',
          isActive: true,
          executedCampUnit: 0,
          otUnit: 0,
        }],
      },
    );
    expect(screen.getByLabelText('Total Hours').value).toBe('06:00');
    expect(screen.queryByLabelText('Camp Duration')).toBeNull();
    expect(screen.getByLabelText('Extra hours').value).toBe('02:00');
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('does not use scheduled start/end duration for Extra hours', async () => {
    renderExecutionForm({
      inTime: '09:00',
      outTime: '15:00',
      durationHours: 3,
      startTime: '09:00',
      endTime: '12:00',
      clientMasterCampDuration: '',
    });
    expect(screen.getByLabelText('Total Hours').value).toBe('06:00');
    expect(screen.getByLabelText('Extra hours').value).toBe('00:00');
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });

  it('floors manual In Time earlier than camp start', async () => {
    const updateField = vi.fn();
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2026-12-01',
          startTime: '09:00',
          endTime: '12:00',
          durationHours: 3,
          lifecycleStage: 'execution',
          executionStatus: EXECUTION_STATUS.CAMP_SCHEDULED,
          inTime: '08:15',
          outTime: '15:00',
          consumablesUsed: [],
        }}
        updateField={updateField}
        updateFields={vi.fn()}
        activeStage="execution"
        onStageChange={vi.fn()}
        campStatus="approved"
        reachedLifecycleStage="execution"
        campId="camp-1"
        onUploadDocuments={vi.fn()}
      />,
    );
    expect(updateField).toHaveBeenCalledWith('inTime', '09:00');
    expect(await screen.findByText('Consumables Tracking')).toBeTruthy();
  });


  it('locks Camp, Travel, and Overtime payouts when cancelled by Tylo or Client', () => {
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2099-08-01',
          startTime: '09:00',
          endTime: '12:00',
          lifecycleStage: 'financial',
          executionStatus: 'Cancelled by Client',
          campAmount: 0,
          travelling: 0,
          overtimeExpense: 0,
          otherExpenses: 0,
        }}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="financial"
        onStageChange={vi.fn()}
        campStatus="cancelled"
        reachedLifecycleStage="financial"
        campId="camp-1"
      />,
    );
    expect(screen.getByLabelText('Camp Payout').disabled).toBe(true);
    expect(screen.getByLabelText('Travel Payout').disabled).toBe(true);
    expect(screen.getByLabelText('Overtime Payout').disabled).toBe(true);
    expect(screen.getByLabelText('Other Payouts').disabled).toBe(false);
  });

  it('keeps Other Payouts editable for all users even when Financial stage is read-only', () => {
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2099-08-01',
          startTime: '09:00',
          endTime: '12:00',
          lifecycleStage: 'financial',
          executionStatus: 'Cancelled by Tylo',
          financePaymentStatus: 'paid',
          campAmount: 0,
          travelling: 0,
          overtimeExpense: 0,
          otherExpenses: 25,
        }}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="financial"
        onStageChange={vi.fn()}
        campStatus="cancelled"
        reachedLifecycleStage="financial"
        stageReadOnly={{ financial: true }}
        campId="camp-1"
      />,
    );
    expect(screen.getByLabelText('Camp Payout').disabled).toBe(true);
    expect(screen.getByLabelText('Camp Revenue').disabled).toBe(true);
    expect(screen.getByLabelText('Other Payouts').disabled).toBe(false);
    expect(screen.getByText(/Other Payouts stays editable for all users/i)).toBeTruthy();
  });

  it('keeps all payout fields editable for executed camps', () => {
    render(
      <CampLifecycleForm
        form={{
          ...emptyLifecycleForm(),
          campDate: '2099-08-01',
          startTime: '09:00',
          endTime: '12:00',
          lifecycleStage: 'financial',
          executionStatus: EXECUTION_STATUS.CAMP_COMPLETED,
          campAmount: 1800,
          travelling: 200,
          overtimeExpense: 100,
          otherExpenses: 50,
        }}
        updateField={vi.fn()}
        updateFields={vi.fn()}
        activeStage="financial"
        onStageChange={vi.fn()}
        campStatus="executed"
        reachedLifecycleStage="financial"
        campId="camp-1"
      />,
    );
    expect(screen.getByLabelText('Camp Payout').disabled).toBe(false);
    expect(screen.getByLabelText('Travel Payout').disabled).toBe(false);
    expect(screen.getByLabelText('Overtime Payout').disabled).toBe(false);
    expect(screen.getByLabelText('Other Payouts').disabled).toBe(false);
  });

  it('keeps the km field editable without PIN-missing helper copy', () => {
    renderExecutionForm({
      kmRoundTrip: '',
      kmRoundTripSource: '',
      kmRoundTripEstimateStatus: '',
    });
    expect(screen.queryByText(/PIN code is missing/i)).toBeNull();
    const km = screen.getByLabelText('Travelled Kms (Round Trip)');
    expect(km.disabled).toBe(false);
  });

  it('defaults Any Escalation to No Escalation with issue categories available', () => {
    renderExecutionForm({ anyEscalation: 'No Escalation' });
    const escalation = screen.getByLabelText('Any Escalation?');
    expect(escalation.value).toBe('No Escalation');
    expect(Array.from(escalation.options).map((opt) => opt.textContent)).toEqual([
      'No Escalation',
      'Request Issue',
      'Onboarding & Training',
      'Delayed Confirmation',
      'HCW Backout',
      'Punctuality Related',
      'Grooming & Knowledge',
      'HCW Unavailability',
      'Device / Inventory Issue',
      'SOP Not Followed',
    ]);
  });
});

describe('overtime follows the times', () => {
  afterEach(() => cleanup());

  const pricing = [{ _id: 'm1', programName: 'Screening', campName: 'BMD', campDuration: '4:00', otUnit: 400, executedCampUnit: 5000, isActive: true }];
  let current;
  let change;
  function Harness({ initial, stage }) {
    const [form, setForm] = useState(initial);
    const updateFields = useCallback((patch) => setForm((prev) => ({ ...prev, ...patch })), []);
    const updateField = useCallback((key, value) => updateFields({ [key]: value }), [updateFields]);
    current = form;
    change = updateFields;
    return (
      <CampLifecycleForm
        form={form} updateField={updateField} updateFields={updateFields} activeStage={stage} onStageChange={() => {}} isAdmin
        campStatus="executed" reachedLifecycleStage="financial" campId="camp-1" clientMasterRecords={pricing} onUploadDocuments={() => {}}
      />
    );
  }
  const saved = (extra) => ({
    ...emptyLifecycleForm(), campDate: '2026-12-10', startTime: '09:00', campaignType: 'Screening', campaignName: 'BMD', status: 'executed', chargeableStatus: 'Chargeable',
    executionStatus: EXECUTION_STATUS.CAMP_COMPLETED, inTime: '09:00', outTime: '15:13', totalHours: 6.22, clientMasterCampDuration: '4:00',
    campRevenue: 5000, overtimeRevenue: 886.67, totalRevenue: 5886.67, ...extra,
  });

  it.each(['execution', 'financial'])('works out overtime again as soon as the Out Time changes (%s stage)', (stage) => {
    render(<Harness initial={saved()} stage={stage} />);
    expect(current.overtimeRevenue).toBe(886.67);
    for (const [outTime, overtime] of [['16:00', 1200], ['14:30', 600], ['12:45', 0], ['15:13', 886.67]]) {
      act(() => change({ outTime }));
      expect([current.overtimeRevenue, current.totalRevenue]).toEqual([overtime, 5000 + overtime]);
    }
  });

  it('does so when another amount was typed by hand, and leaves typed overtime until the times change', () => {
    render(<Harness initial={saved({ otherRevenue: 250, overtimeRevenue: 900, totalRevenue: 6150 })} stage="financial" />);
    expect(current.overtimeRevenue).toBe(900);
    act(() => change({ outTime: '16:00' }));
    expect([current.otherRevenue, current.overtimeRevenue, current.totalRevenue]).toEqual([250, 1200, 6450]);
  });
});
