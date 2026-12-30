import { useEffect, useMemo, useRef, useState } from 'react';
import { bindAutofillBlock, bindAutofillBlockSelect } from '../../../shared/suppressBrowserAutofill.js';
import CampAddressField from './CampAddressField.jsx';
import CampLocationFields from './CampLocationFields.jsx';
import { CampNameSelect } from './CampNameSelect';
import { DateInput } from './DateInput';
import { TimeInput } from '../../../components/ui/TimeInput.jsx';
import OtherAwareSelect from '../../../components/ui/OtherAwareSelect.jsx';
import { PhoneField } from '../../../components/ui/PhoneField.jsx';
import { formatDate, formatDateTime, formatDurationHhMm, formatTime } from '../../../shared/dateFormat.js';
import { CampFormInput } from './CampFormInput.jsx';
import CampTravelKmField from './CampTravelKmField.jsx';
import { CampClientTypeahead } from './CampClientTypeahead.jsx';
import { usePicklistOptions } from '../../../shared/usePicklistOptions.js';
import { CampLifecycleStepper } from './CampLifecycleStepper';
import CampDeviceAllocatePanel from '../../deviceSchedule/CampDeviceAllocatePanel.jsx';
import {
  CAMP_SOURCE_OPTIONS,
  CONTACT_PERSON_LEVEL_OPTIONS,
  CHARGEABLE_STATUSES,
  ATTIRE_CHECK_OPTIONS,
  ANY_ESCALATION_OPTIONS,
  computeLifecycleDerived,
  canEditLifecycleStage,
  canVisitLifecycleStage,
  hasReachedLifecycleStage,
  lifecycleStageIndex,
  normalizeLifecycleStage,
  isExecutionReadyForFinance,
  isExecutionCancellationForFinance,
  resolveCancelledClosureExecutionStatus,
  normalizeExecutionDocType,
  EXECUTION_STATUS,
  normalizeExecutionStatus,
  isExecutionCancellationStatus,
  resolveEffectiveExecutionStatus,
  executionStatusLabel,
  EXECUTION_STATUS_ADMIN_OPTIONS,
  executionStatusAdminValue,
  computePunctualityLateness,
  formatLatenessHhMm,
} from '../constants/campLifecycle';
import { financialWorkflowStatus } from '../constants/campWorkflowStatuses.js';
import { ACTION } from '../../../shared/labels.js';
import { validateRequestStageForm } from '../utils/validateRequestStage';
import {
  DOCTOR_SPECIALTY_OPTIONS,
  isCampDateNeedingApproval,
  isFutureRequestDate,
  isRequestDateNeedingApproval,
  localTodayIso,
} from '../constants/doctorSpecialty';
import { CampAssignmentStage } from './CampAssignmentStage';
import CampConsumablesUsed from './CampConsumablesUsed.jsx';
import { CampConsentSummary } from './CampConsentSummary.jsx';
import { CampExecutionDocuments } from './CampExecutionDocuments.jsx';
import {
  DEFAULT_CONTACT_PERSON_LEVEL,
  emptyContactPerson,
  syncPrimaryContactFields,
} from '../utils/campContactPersons';
import { formatDoctorName, formatDoctorNameLive, formatContactPersonName } from '../../../shared/textFormat.js';
import {
  CANCELLATION_LOCKED_PAYOUT_FIELDS,
  FINANCE_PAYOUT_PART_FIELDS,
  FINANCE_REVENUE_PART_FIELDS,
  formatFinanceAmountValue,
  sanitizeFinanceAmountInput,
} from '../utils/campFinanceAmounts.js';
import {
  isCampNonChargeable,
  isCampPartialChargeable,
  looksLikeStaleOvertime,
  overtimeAfterTimeChange,
  parseCampDurationToHours,
  resolveClientMasterPricingFromRecords,
} from '../utils/campClientMasterPricing.js';
import { resolveCapturedInTime } from '../utils/resolveCapturedInTime.js';

function ReadOnlyField({ label, value }) {
  return (
    <label>
      {label}
      <input value={value ?? ''} readOnly className="input-readonly" />
    </label>
  );
}

function FinanceAmountField({ label, value, onChange, disabled, hint }) {
  return (
    <label>
      {label}
      <CampFormInput
        type="text"
        inputMode="decimal"
        value={formatFinanceAmountValue(value)}
        onChange={(e) => onChange(sanitizeFinanceAmountInput(e.target.value))}
        disabled={disabled}
        placeholder="0"
      />
      {hint ? <span className="meta-text">{hint}</span> : null}
    </label>
  );
}

function PunctualityField({ value, campStartTime, inTime }) {
  const [open, setOpen] = useState(false);
  const lateMinutes = computePunctualityLateness(campStartTime, inTime);
  const showInfo = lateMinutes != null;
  const popoverText = lateMinutes <= 0
    ? 'On time (00:00)'
    : `Late by ${formatLatenessHhMm(lateMinutes)}`;

  return (
    <label className="camp-punctuality-field">
      <span className="camp-field-label-row">
        Punctuality
        {showInfo ? (
          <span className="camp-punctuality-info-wrap">
            <button
              type="button"
              className="camp-info-btn camp-punctuality-info-btn"
              aria-label="Show lateness in hours and minutes"
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
            >
              i
            </button>
            {open ? (
              <span className="camp-info-popover camp-punctuality-popover" role="status">
                {popoverText}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
      <input value={value ?? ''} readOnly className="input-readonly" />
    </label>
  );
}

function ExecutionStatusField({
  effectiveStatus,
  storedStatus,
  isAdmin = false,
  canCancel = false,
  disabled = false,
  onChange,
}) {
  // Admin always edits; cancel-capable users need the Cancelled by Tylo/Client choices.
  // Render as a direct grid child (no wrapper) so row baselines stay aligned.
  if (isAdmin || canCancel) {
  return (
      <SelectField
        label="Execution Status"
        value={executionStatusAdminValue(storedStatus || effectiveStatus)}
        onChange={onChange}
        options={EXECUTION_STATUS_ADMIN_OPTIONS}
        disabled={disabled}
        allowBlank={false}
      />
    );
  }
  return (
      <ReadOnlyField label="Execution Status" value={executionStatusLabel(effectiveStatus)} />
  );
}

function SelectField({ label, value, onChange, options, disabled, required, allowBlank = true }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} required={required}>
        {allowBlank ? <option value="">Select…</option> : null}
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const text = typeof opt === 'string' ? opt : opt.label;
          return <option key={val} value={val}>{text}</option>;
        })}
      </select>
    </label>
  );
}

export function CampLifecycleForm({
  form,
  updateField,
  updateFields,
  activeStage,
  onStageChange,
  campStatus = 'pending_review',
  clients = [],
  divisionOptions = [],
  campNameOptions = [],
  programsLoading = false,
  stageReadOnly = {},
  campId = null,
  onUploadDocuments,
  onDeleteDocument,
  uploadBusy = false,
  onDownloadFinanceExport,
  downloadFinanceBusy = false,
  assignedHcwContact = null,
  assignedHcwLoading = false,
  hcwFinanceBlockers = [],
  hcwContacts = [],
  contactsLoading = false,
  onHcwPersonSearch = null,
  onHcwFiltersChange = null,
  clientMasterProfessions = [],
  clientMasterProfession = '',
  clientMasterLoading = false,
  clientMasterHcwGap = '',
  onValidationError,
  reachedLifecycleStage = 'request',
  mappedConsumables = [],
  clientMasterRecords = [],
  onConfirmPayment = null,
  onHoldPayment = null,
  onReleaseHold = null,
  onSubmitToFinance = null,
  canSubmitFinance = false,
  showFinanceSubmit = false,
  submitFinanceBusy = false,
  financialActionBusy = false,
  canSetHistoricalCampDates: _canSetHistoricalCampDates = false,
  isAdmin = false,
  /** Opens Cancelled by Tylo/Client closure modal from Execution Status. */
  canCancelExecution = false,
  onExecutionCancellationPick = null,
  requestOnly = false,
  /** When true, parent renders the lifecycle stepper (e.g. inline camp form chrome). */
  hideStepper = false,
  lockProgramFields = false,
  addressLookup = null,
  /** IST YYYY-MM-DD — earliest camp date that can meet advance booking. */
  minCampDate = '',
  /** Shown under camp date / start time when advance booking fails. */
  advanceBookingError = '',
  /** Shown when advance booking is met (eligibility summary). */
  advanceBookingHint = '',
}) {
  const resolvedActiveStage = normalizeLifecycleStage(activeStage, 'request');
  const clientMasterPricing = useMemo(
    () => resolveClientMasterPricingFromRecords(clientMasterRecords, {
      campaignType: form.campaignType,
      campaignName: form.campaignName,
    }),
    [clientMasterRecords, form.campaignType, form.campaignName],
  );
  const derived = useMemo(
    () => computeLifecycleDerived(form, { pricing: clientMasterPricing }),
    [form, clientMasterPricing],
  );
  const programCampDuration = String(
    clientMasterPricing?.campDuration || form.clientMasterCampDuration || '',
  ).trim();
  const programCampDurationHours = parseCampDurationToHours(programCampDuration);
  const programCampDurationLabel = programCampDurationHours > 0
    ? formatDurationHhMm(programCampDurationHours)
    : '';
  const revenueAutoSyncRef = useRef(true);
  const revenueSyncCampKeyRef = useRef('');
  /** The hours the overtime on screen was worked out for. */
  const overtimeHoursRef = useRef(null);

  useEffect(() => {
    const campKey = String(campId || form._id || form.campId || '');
    if (revenueSyncCampKeyRef.current !== campKey) {
      revenueSyncCampKeyRef.current = campKey;
      revenueAutoSyncRef.current = true;
      overtimeHoursRef.current = null;
    }
  }, [campId, form._id, form.campId]);

  // Snapshot Program Configuration Camp Duration onto the camp for Extra Hours.
  useEffect(() => {
    const next = String(clientMasterPricing?.campDuration || '').trim();
    if (!next || !updateFields) return;
    if (String(form.clientMasterCampDuration || '').trim() === next) return;
    updateFields({ clientMasterCampDuration: next });
  }, [clientMasterPricing?.campDuration, form.clientMasterCampDuration, updateFields]);

  // Manual In Time never earlier than camp start.
  useEffect(() => {
    if (!updateField || !form.inTime) return;
    const clamped = resolveCapturedInTime(form.inTime, form.startTime, form.campDate);
    if (clamped && clamped !== String(form.inTime || '').trim()) {
      updateField('inTime', clamped);
    }
  }, [form.inTime, form.startTime, form.campDate, updateField]);

  useEffect(() => {
    if (!clientMasterPricing || !updateFields || !derived.revenueAutoCalculated) return;

    const isPartial = isCampPartialChargeable(form);
    // Partial: Camp Revenue stays blank/manual.
    const autoRevenueKeys = isPartial
      ? FINANCE_REVENUE_PART_FIELDS.filter((key) => key !== 'campRevenue')
      : FINANCE_REVENUE_PART_FIELDS;
    const formula = {
      travelRevenue: derived.formulaTravelRevenue,
      overtimeRevenue: derived.formulaOvertimeRevenue,
      otherRevenue: derived.formulaOtherRevenue,
    };
    if (!isPartial) {
      formula.campRevenue = derived.formulaCampRevenue;
    }
    const campRevenueForTotal = isPartial
      ? Number(form.campRevenue || 0)
      : Number(formula.campRevenue || 0);
    formula.totalRevenue = Math.round((
      campRevenueForTotal
      + Number(formula.travelRevenue || 0)
      + Number(formula.overtimeRevenue || 0)
      + Number(formula.otherRevenue || 0)
    ) * 100) / 100;

    // Non-Chargeable → force all revenue to 0.
    const forceZeroFinancialUnits = isCampNonChargeable(form);
    if (forceZeroFinancialUnits) {
      updateFields({
        campRevenue: 0,
        travelRevenue: 0,
        overtimeRevenue: 0,
        otherRevenue: 0,
        totalRevenue: 0,
      });
      return;
    }
    // New times mean new overtime, also when another amount on the camp was typed by hand.
    const hours = Number(derived.totalHours) || 0;
    const newOvertime = overtimeAfterTimeChange(overtimeHoursRef.current, hours, clientMasterPricing);
    if (hours > 0) overtimeHoursRef.current = hours;
    if (newOvertime != null && Number(form.overtimeRevenue || 0) !== newOvertime) {
      const parts = { ...form, overtimeRevenue: newOvertime };
      updateFields({
        overtimeRevenue: newOvertime,
        totalRevenue: Math.round(FINANCE_REVENUE_PART_FIELDS.reduce((sum, key) => sum + Number(parts[key] || 0), 0) * 100) / 100,
      });
      return;
    }
    if (!revenueAutoSyncRef.current) return;

    const staleOvertime = looksLikeStaleOvertime(
      { ...form, totalHours: derived.totalHours },
      clientMasterPricing,
    );
    // Manual override = a non-zero stored part that no longer matches the formula.
    // Incomplete auto-fill (e.g. Other=400, Camp=0) must keep syncing.
    const manualOverride = autoRevenueKeys.some((key) => {
      if (key === 'overtimeRevenue' && staleOvertime) return false;
      const stored = Number(form[key] || 0);
      const expected = Number(formula[key] || 0);
      return stored !== 0 && stored !== expected;
    });
    if (manualOverride) {
      revenueAutoSyncRef.current = false;
      return;
    }

    const same = autoRevenueKeys.every(
      (key) => Number(form[key] || 0) === Number(formula[key] || 0),
    ) && Number(form.totalRevenue || 0) === Number(formula.totalRevenue || 0);
    if (same) return;
    updateFields(formula);
  }, [
    clientMasterPricing,
    derived.revenueAutoCalculated,
    derived.formulaCampRevenue,
    derived.formulaTravelRevenue,
    derived.formulaOvertimeRevenue,
    derived.formulaOtherRevenue,
    derived.formulaTotalRevenue,
    form.campRevenue,
    form.travelRevenue,
    form.overtimeRevenue,
    form.durationHours,
    form.clientMasterCampDuration,
    form.otherRevenue,
    form.totalRevenue,
    form.chargeableStatus,
    form.campDate,
    form.status,
    form.executionStatus,
    form.assignmentRefusalReason,
    form.cancelledBy,
    derived.totalHours,
    updateFields,
  ]);
  const { options: specialtyOptions } = usePicklistOptions('camp.doctorSpecialty', DOCTOR_SPECIALTY_OPTIONS);
  const requestDateFuture = isFutureRequestDate(form.requestDate);
  const requestDateNeedsApproval = isRequestDateNeedingApproval(form.requestDate);
  const campDateNeedsApproval = isCampDateNeedingApproval(form.campDate);
  const todayIso = localTodayIso();

  const stageDisabled = (stage) => stageReadOnly[stage] ?? false;

  function renderRequestStage() {
    const disabled = stageDisabled('request');
    const defaultContactLevel = lockProgramFields
      ? ''
      : (form.contactPersonLevel || DEFAULT_CONTACT_PERSON_LEVEL);
    const contactPersons = Array.isArray(form.contactPersons) && form.contactPersons.length
      ? form.contactPersons
      : [emptyContactPerson(defaultContactLevel)];
    const singleDivisionOption = divisionOptions.length === 1;
    const singleMethodOption = campNameOptions.length === 1;

    const updateContactPerson = (index, patch) => {
      const next = contactPersons.map((contact, i) => (
        i === index ? { ...contact, ...patch } : contact
      ));
      updateFields?.(syncPrimaryContactFields(next));
    };

    const addContactPerson = () => {
      updateFields?.(syncPrimaryContactFields([
        ...contactPersons,
        emptyContactPerson(defaultContactLevel),
      ]));
    };

    const removeContactPerson = (index) => {
      const next = contactPersons.filter((_, i) => i !== index);
      updateFields?.(syncPrimaryContactFields(next.length ? next : [emptyContactPerson()]));
    };

    return (
      <div className="camp-request-form">
        <div className="form-grid camp-request-grid">
          {lockProgramFields ? null : (
            <>
          <div className="camp-request-source-client-row full">
            <SelectField
              label="Source of Request"
              value={form.source}
              onChange={(v) => updateField('source', v)}
              options={CAMP_SOURCE_OPTIONS}
              disabled={disabled}
              required
            />
            <CampClientTypeahead
              value={form.clientId}
              selectedLabel={form.clientName || clients.find((c) => String(c._id) === String(form.clientId))?.name || ''}
              onChange={(clientId, client) => {
                updateFields?.({
                  clientId,
                  clientName: client?.name || '',
                });
              }}
              disabled={disabled}
              required
            />
          </div>
          <div className="camp-request-division-method-row full">
            <label>
              Division / Therapy
              <select
                value={form.campaignType}
                onChange={(e) => updateField('campaignType', e.target.value)}
                disabled={disabled || programsLoading || !form.clientId || !divisionOptions.length || singleDivisionOption}
                required
              >
                <option value="">{programsLoading ? 'Loading…' : singleDivisionOption ? form.campaignType : 'Select division / therapy'}</option>
                {divisionOptions.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label>
              Method
              <CampNameSelect
                value={form.campaignName}
                onChange={(v) => updateField('campaignName', v)}
                disabled={disabled || programsLoading || !form.clientId || !form.campaignType || !campNameOptions.length || singleMethodOption}
                required
                options={campNameOptions}
                emptyLabel={!form.clientId ? 'Select Client first' : !form.campaignType ? 'Select division first' : singleMethodOption ? form.campaignName : 'Select method'}
              />
            </label>
          </div>
            </>
          )}
          {lockProgramFields ? (
            <>
              <div className="camp-request-pair-row full">
                <label>
                  Doctor Name
                  <CampFormInput
                    value={form.doctorName}
                    onChange={(e) => updateField('doctorName', formatDoctorNameLive(e.target.value))}
                    onBlur={(e) => updateField('doctorName', formatDoctorName(e.target.value))}
                    disabled={disabled}
                    required
                    placeholder="e.g. Rajesh Kumar"
                  />
                </label>
                <label>
                  Legacy Code
                  <CampFormInput value={form.doctorCode} onChange={(e) => updateField('doctorCode', e.target.value)} disabled={disabled} required />
                </label>
              </div>
              <div className="camp-request-pair-row full">
                <label>
                  Specialty
                  <OtherAwareSelect
                    options={specialtyOptions}
                    value={form.speciality}
                    onChange={(e) => updateField('speciality', e.target.value)}
                    picklistKey="camp.doctorSpecialty"
                    otherLabel="Other (Specify Others)"
                    source="camp.request"
                    placeholder="Select specialty…"
                    disabled={disabled}
                    required
                  />
                </label>
            <label>
              Camp Date
              <DateInput
                hideLabel
                value={form.campDate}
                onChange={(v) => updateField('campDate', v)}
                disabled={disabled}
                required
                    min={minCampDate || undefined}
              />
            </label>
              </div>
              {campDateNeedsApproval ? (
                <p className="meta-text full camp-request-date-warning">
                  Camp date is more than 2 days before today and needs Reporting Manager approval.
                </p>
              ) : null}
              {advanceBookingError ? (
                <p className="meta-text full camp-request-date-warning camp-request-date-warning--error" role="alert">
                  {advanceBookingError}
                </p>
              ) : advanceBookingHint ? (
                <p className="meta-text full camp-request-date-hint" role="status">
                  {advanceBookingHint}
                </p>
              ) : null}
              <div className="camp-request-pair-row full">
                <label>
                  Start Time
                  <TimeInput
                    hideLabel
                    label="Start Time"
                    value={form.startTime}
                    onChange={(v) => updateField('startTime', v)}
                    disabled={disabled}
                    required
                  />
                </label>
                <label>
                  End Time
                  <TimeInput
                    hideLabel
                    label="End Time"
                    value={form.endTime}
                    onChange={(v) => updateField('endTime', v)}
                    disabled={disabled}
                    required
                  />
                </label>
              </div>
            </>
          ) : (
            <>
              <div className="camp-request-dates-row full">
            <label>
              Request Date
              <DateInput
                hideLabel
                value={form.requestDate}
                onChange={(v) => updateField('requestDate', v)}
                disabled={disabled}
                    max={todayIso}
                  />
                </label>
                <label>
                  Camp Date
                  <DateInput
                    hideLabel
                    value={form.campDate}
                    onChange={(v) => updateField('campDate', v)}
                    disabled={disabled}
                    required
                    min={minCampDate || undefined}
              />
            </label>
          </div>
              {requestDateFuture ? (
            <p className="meta-text full camp-request-date-warning camp-request-date-warning--error">
                  Request date cannot be in the future.
            </p>
          ) : null}
              {requestDateNeedsApproval ? (
                <p className="meta-text full camp-request-date-warning">
                  Request date is more than 2 days before today and needs Reporting Manager approval.
            </p>
          ) : null}
              {campDateNeedsApproval ? (
            <p className="meta-text full camp-request-date-warning">
                  Camp date is more than 2 days before today and needs Reporting Manager approval.
                </p>
              ) : null}
              {advanceBookingError ? (
                <p className="meta-text full camp-request-date-warning camp-request-date-warning--error" role="alert">
                  {advanceBookingError}
                </p>
              ) : advanceBookingHint ? (
                <p className="meta-text full camp-request-date-hint" role="status">
                  {advanceBookingHint}
            </p>
          ) : null}
          {form.campDateUnconfirmed ? (
            <div className="camp-start-time-notice full" role="status">
              <span>
                The camp date could not be read from the booking. Enter the correct date, or confirm this one. No messages go out until then.
              </span>
              {disabled ? null : (
                <button type="button" className="btn secondary btn-sm" onClick={() => updateField('campDateUnconfirmed', false)}>
                  Confirm {formatDate(form.campDate)}
                </button>
              )}
            </div>
          ) : null}
          <div className="camp-request-times full">
            <label>
              Camp Start Time
                  <TimeInput
                    hideLabel
                    label="Camp Start Time"
                    value={form.startTime}
                    onChange={(v) => updateField('startTime', v)}
                    disabled={disabled}
                    required
                  />
            </label>
            <label>
              Camp End Time
                  <TimeInput
                    hideLabel
                    label="Camp End Time"
                    value={form.endTime}
                    onChange={(v) => updateField('endTime', v)}
                    disabled={disabled}
                    required
                  />
            </label>
                <ReadOnlyField label="Camp Duration" value={programCampDurationLabel} />
            <ReadOnlyField label="Camp Slot" value={derived.campSlot} />
          </div>
          {form.startTimeMissing ? (
            <div className="camp-start-time-notice full" role="status">
              <span>
                No start time was given for this camp, so {formatTime(form.startTime)} was filled in. Enter the correct time, or confirm this one.
              </span>
              {disabled ? null : (
                <button type="button" className="btn secondary btn-sm" onClick={() => updateField('startTimeMissing', false)}>
                  Confirm {formatTime(form.startTime)}
                </button>
              )}
            </div>
          ) : null}
          <div className="camp-request-doctor-row full">
            <label>
              Doctor Name
              <CampFormInput
                value={form.doctorName}
                    onChange={(e) => updateField('doctorName', formatDoctorNameLive(e.target.value))}
                onBlur={(e) => updateField('doctorName', formatDoctorName(e.target.value))}
                disabled={disabled}
                required
              />
            </label>
            <label>
                  Legacy Code
              <CampFormInput value={form.doctorCode} onChange={(e) => updateField('doctorCode', e.target.value)} disabled={disabled} required />
            </label>
            <label>
              Doctor Type / Specialty
              <OtherAwareSelect
                options={specialtyOptions}
                value={form.speciality}
                onChange={(e) => updateField('speciality', e.target.value)}
                picklistKey="camp.doctorSpecialty"
                otherLabel="Other (Specify Others)"
                source="camp.request"
                disabled={disabled}
                    required
              />
            </label>
          </div>
            </>
          )}
          <div className="full field camp-address-field-block">
            <span className="camp-address-field-label">
              Camp / Clinic Address{!disabled ? ' *' : ''}
            </span>
            <CampAddressField
              disabled={disabled}
              required
              lookup={addressLookup}
              value={{
                campAddress: form.campAddress || '',
                googlePlaceId: form.googlePlaceId || '',
                latitude: form.latitude || '',
                longitude: form.longitude || '',
              }}
              onChange={(loc) => {
                updateFields?.({
                  campAddress: loc.campAddress ?? form.campAddress,
                  addressManualEntry: loc.addressManualEntry !== false,
                  googlePlaceId: loc.googlePlaceId ?? '',
                  latitude: loc.latitude ?? '',
                  longitude: loc.longitude ?? '',
                  ...(loc.pinCode ? { pincode: loc.pinCode } : {}),
                  ...(form.hqManuallyEdited ? {} : { hq: loc.city ?? form.city ?? '' }),
                });
              }}
            />
          </div>
          {lockProgramFields ? (
            <CampLocationFields
              pinAndCityOnly
              disabled={disabled}
              required
              value={{
                city: form.city || '',
                cityId: form.cityId || '',
                state: form.state || '',
                district: form.district || '',
                pincode: form.pincode || '',
                zone: form.zone || '',
                stateId: form.stateId || '',
                districtId: form.districtId || '',
              }}
              onChange={(loc) => {
                updateFields?.({
                  city: loc.city || '',
                  cityId: loc.cityId || '',
                  state: loc.state || '',
                  district: loc.district || '',
                  pincode: loc.pincode || '',
                  zone: loc.zone || '',
                  stateId: loc.stateId || '',
                  districtId: loc.districtId || '',
                  ...(form.hqManuallyEdited ? {} : { hq: loc.city || '' }),
                });
              }}
            />
          ) : (
          <div className="camp-request-location-row full">
            <CampLocationFields
              disabled={disabled}
              required
              value={{
                city: form.city || '',
                cityId: form.cityId || '',
                state: form.state || '',
                district: form.district || '',
                pincode: form.pincode || '',
                zone: form.zone || '',
                stateId: form.stateId || '',
                districtId: form.districtId || '',
              }}
              onChange={(loc) => {
                updateFields?.({
                  city: loc.city || '',
                  cityId: loc.cityId || '',
                  state: loc.state || '',
                  district: loc.district || '',
                  pincode: loc.pincode || '',
                  zone: loc.zone || '',
                  stateId: loc.stateId || '',
                  districtId: loc.districtId || '',
                  ...(form.hqManuallyEdited ? {} : { hq: loc.city || '' }),
                });
              }}
            />
          </div>
          )}
          {lockProgramFields ? (
            <>
              <div className="camp-request-contacts full">
                {contactPersons.map((contact, index) => (
                  <div className="camp-request-contact-block" key={`contact-${index}`}>
                    <div className="camp-request-pair-row full">
                      <label>
                        <span className="camp-request-contact-label">
                          Contact Person Level
                          {index === 0 ? (
                            <button
                              type="button"
                              className="camp-contact-add-btn"
                              onClick={addContactPerson}
                              disabled={disabled}
                              aria-label="Add another contact person"
                              title="Add contact person"
                            >
                              +
                            </button>
                          ) : null}
                        </span>
                        <select
                          {...bindAutofillBlockSelect()}
                          value={contact.level || ''}
                          onChange={(e) => updateContactPerson(index, { level: e.target.value })}
                          disabled={disabled}
                          required
                          aria-label="Contact Person Level"
                        >
                          <option value="">Select…</option>
                          {CONTACT_PERSON_LEVEL_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Contact Person Name
                        <CampFormInput
                          value={contact.name || ''}
                          onChange={(e) => updateContactPerson(index, { name: e.target.value })}
                          onBlur={(e) => updateContactPerson(index, { name: formatContactPersonName(e.target.value) })}
                          disabled={disabled}
                          required
                        />
                      </label>
                    </div>
                    <div className="camp-request-pair-row full">
                      <label>
                        Contact Person Number
                        <CampFormInput
                          type="text"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit mobile number"
                          value={contact.phone || ''}
                          onChange={(e) => updateContactPerson(index, { phone: e.target.value.replace(/[^\d]/g, '').slice(0, 10) })}
                          disabled={disabled}
                          required
                        />
                      </label>
                      {index === 0 ? (
                        <label>
                          HQ (Headquarter)
                          <CampFormInput
                            value={form.hq}
                            onChange={(e) => updateFields?.({ hq: e.target.value, hqManuallyEdited: true })}
                            disabled={disabled}
                            required
                          />
                        </label>
                      ) : (
                        <div className="camp-request-contact-remove-cell">
                          <button
                            type="button"
                            className="camp-contact-remove-btn"
                            onClick={() => removeContactPerson(index)}
                            disabled={disabled}
                            aria-label={`Remove contact person ${index + 1}`}
                            title="Remove contact person"
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="camp-request-pair-row full">
                <label>
                  Expected Patients
                  <CampFormInput
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={form.expectedPatients === '' || form.expectedPatients == null ? '' : String(form.expectedPatients)}
                    onChange={(e) => updateField('expectedPatients', e.target.value.replace(/[^\d]/g, ''))}
                    disabled={disabled}
                    required
                  />
                </label>
                <label>
                  Remarks
                  <CampFormInput
                    type="text"
                    value={form.remarks}
                    onChange={(e) => updateField('remarks', e.target.value)}
                    disabled={disabled}
                    required={Boolean(lockProgramFields || requestOnly)}
                  />
                </label>
              </div>
            </>
          ) : (
            <>
          <div className="camp-request-contacts full">
            {contactPersons.map((contact, index) => (
              <div className="camp-request-contact-row" key={`contact-${index}`}>
                <label>
                  <span className="camp-request-contact-label">
                    Contact Person Level
                    {index === 0 ? (
                      <button
                        type="button"
                        className="camp-contact-add-btn"
                        onClick={addContactPerson}
                        disabled={disabled}
                        aria-label="Add another contact person"
                        title="Add contact person"
                      >
                        +
                      </button>
                    ) : null}
                  </span>
                  <select
                    {...bindAutofillBlockSelect()}
                    value={contact.level || DEFAULT_CONTACT_PERSON_LEVEL}
                    onChange={(e) => updateContactPerson(index, { level: e.target.value })}
                    disabled={disabled}
                    required
                  >
                    <option value="">Select…</option>
                    {CONTACT_PERSON_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Contact Person Name
                  <CampFormInput
                    value={contact.name || ''}
                    onChange={(e) => updateContactPerson(index, { name: e.target.value })}
                    onBlur={(e) => updateContactPerson(index, { name: formatContactPersonName(e.target.value) })}
                    disabled={disabled}
                    required
                  />
                </label>
                <PhoneField
                  label="Contact Person Number"
                  value={contact.phone || ''}
                  onChange={(value) => updateContactPerson(index, { phone: value })}
                  required
                  disabled={disabled}
                />
                {index > 0 ? (
                  <button
                    type="button"
                    className="camp-contact-remove-btn"
                    onClick={() => removeContactPerson(index)}
                    disabled={disabled}
                    aria-label={`Remove contact person ${index + 1}`}
                    title="Remove contact person"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <div className="camp-request-footer-row full">
            <label>
              HQ
              <CampFormInput
                value={form.hq}
                onChange={(e) => updateFields?.({ hq: e.target.value, hqManuallyEdited: true })}
                disabled={disabled}
                required
              />
            </label>
            <label>
              Expected Patients
              <CampFormInput
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={form.expectedPatients === '' || form.expectedPatients == null ? '' : String(form.expectedPatients)}
                onChange={(e) => updateField('expectedPatients', e.target.value.replace(/[^\d]/g, ''))}
                disabled={disabled}
                required
              />
            </label>
            <label>
              Remarks
              <CampFormInput
                type="text"
                value={form.remarks}
                onChange={(e) => updateField('remarks', e.target.value)}
                disabled={disabled}
                    required={Boolean(requestOnly)}
              />
            </label>
          </div>
            </>
          )}
        </div>
        {!requestOnly && Array.isArray(form.formResponses) && form.formResponses.length ? (
          <section className="camp-form-responses" aria-label="Additional details from the request form">
            <h4 className="camp-form-responses__title">Additional details (from the request form)</h4>
            <dl className="camp-form-responses__list">
              {form.formResponses.map((row) => (
                <div key={row.key} className="camp-form-responses__row">
                  <dt>{row.label || row.key}</dt>
                  <dd>{row.value === true ? 'Yes' : Array.isArray(row.value) ? row.value.join(', ') : String(row.value ?? '')}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </div>
    );
  }

  function renderAssignmentStage() {
    return (
      <CampAssignmentStage
        form={form}
        updateField={updateField}
        updateFields={updateFields}
        hcwContacts={hcwContacts}
        contactsLoading={contactsLoading}
        onHcwPersonSearch={onHcwPersonSearch}
        onHcwFiltersChange={onHcwFiltersChange}
        clientMasterProfessions={clientMasterProfessions}
        clientMasterProfession={clientMasterProfession}
        clientMasterLoading={clientMasterLoading}
        clientMasterHcwGap={clientMasterHcwGap}
        clientMasterRecords={clientMasterRecords}
        disabled={stageDisabled('assignment')}
        campStatus={campStatus}
        excludeCampId={campId || ''}
        isAdmin={isAdmin}
      />
    );
  }

  function renderExecutionStage() {
    const disabled = stageDisabled('execution');
    const cancelledClosure = campStatus === 'cancelled'
      && isExecutionCancellationForFinance({ status: campStatus, ...form });
    const effectiveStatus = cancelledClosure
      ? (resolveCancelledClosureExecutionStatus({ status: campStatus, ...form }) || resolveEffectiveExecutionStatus(form))
      : resolveEffectiveExecutionStatus(form);
    const docs = Array.isArray(form.executionDocuments) ? form.executionDocuments : [];
    const doctorForms = docs.filter((d) => normalizeExecutionDocType(d.docType) === 'doctor_form').length;
    const patientForms = docs.filter((d) => normalizeExecutionDocType(d.docType) === 'patient_form').length;
    const readyForFinance = !cancelledClosure && isExecutionReadyForFinance(form, mappedConsumables);
    const needsExecutionDetails = !cancelledClosure
      && effectiveStatus === EXECUTION_STATUS.MARKED_EXECUTED
      && !readyForFinance;

    return (
      <>
        {String(form.assignmentNote || '').trim() ? (
          <div className="camp-lifecycle-assignment-note" role="note">
            <strong>Assignment note</strong>
            <p>{String(form.assignmentNote).trim()}</p>
          </div>
        ) : null}
        <div className="form-grid camp-execution-fields-grid">
          <SelectField
            label="Chargeable Status"
            value={form.chargeableStatus}
            onChange={(v) => updateField('chargeableStatus', v)}
            options={CHARGEABLE_STATUSES}
            disabled={disabled}
          />
          <ExecutionStatusField
            effectiveStatus={effectiveStatus}
            storedStatus={form.executionStatus}
            isAdmin={isAdmin}
            canCancel={canCancelExecution && !cancelledClosure}
            disabled={disabled || cancelledClosure}
            onChange={(value) => {
              if (
                value === EXECUTION_STATUS.MARKED_EXECUTED
                && normalizeExecutionStatus(form.executionStatus) === EXECUTION_STATUS.CAMP_COMPLETED
              ) {
                updateField('executionStatus', EXECUTION_STATUS.CAMP_COMPLETED);
                return;
              }
              const next = normalizeExecutionStatus(value);
              const prev = normalizeExecutionStatus(form.executionStatus);
              if (
                isExecutionCancellationStatus(next)
                && typeof onExecutionCancellationPick === 'function'
                && next !== prev
              ) {
                onExecutionCancellationPick(next, prev || form.executionStatus);
                return;
              }
              updateField('executionStatus', value);
            }}
          />
          <SelectField
            label="Any Escalation?"
            value={form.anyEscalation}
            onChange={(v) => updateField('anyEscalation', v)}
            options={ANY_ESCALATION_OPTIONS}
            allowBlank={false}
                disabled={disabled}
          />
          <label>
            In Time
            <CampFormInput
              value={form.inTime}
              onChange={(e) => {
                const raw = e.target.value;
                const clamped = resolveCapturedInTime(raw, form.startTime, form.campDate);
                updateField('inTime', clamped || raw);
              }}
              onBlur={(e) => {
                const clamped = resolveCapturedInTime(e.target.value, form.startTime, form.campDate);
                if (clamped && clamped !== form.inTime) updateField('inTime', clamped);
              }}
              disabled={disabled}
              placeholder="HH:MM"
            />
          </label>
          <label>
            Out Time
            <CampFormInput value={form.outTime} onChange={(e) => updateField('outTime', e.target.value)} disabled={disabled} placeholder="HH:MM" />
          </label>
          <ReadOnlyField label="Total Hours" value={formatDurationHhMm(derived.totalHours)} />
          <ReadOnlyField label="Extra hours" value={formatDurationHhMm(derived.extraHours)} />
          <CampTravelKmField
            value={form.kmRoundTrip}
            source={form.kmRoundTripSource}
            status={form.kmRoundTripEstimateStatus}
            reason={form.kmRoundTripManualReason}
            disabled={disabled}
            onKmChange={(next) => {
              if (form.kmRoundTripSource !== 'manual' && String(next) !== String(form.kmRoundTrip)) {
                updateFields?.({
                  kmRoundTrip: next,
                  kmRoundTripSource: 'manual',
                });
                return;
              }
              updateField('kmRoundTrip', next);
            }}
            onReasonChange={(reason) => updateField('kmRoundTripManualReason', reason)}
          />
          <PunctualityField
            value={derived.punctuality}
            campStartTime={form.startTime}
            inTime={form.inTime}
          />
          <SelectField label="Attire" value={form.attire} onChange={(v) => updateField('attire', v)} options={ATTIRE_CHECK_OPTIONS} disabled={disabled} />
          <label>
            Patients Screened
            <CampFormInput type="number" value={form.patientsCount} onChange={(e) => updateField('patientsCount', Number(e.target.value))} disabled={disabled} />
          </label>
          <label>
            Product Count
            <CampFormInput type="number" value={form.rxCount} onChange={(e) => updateField('rxCount', Number(e.target.value))} disabled={disabled} />
          </label>
          {isAdmin && reachedLifecycleStage === 'financial' ? (
            <p className="meta-text camp-execution-action-note full">
              Admin can update execution details after Finance. Save keeps the camp on Finance &amp; Settlement.
            </p>
          ) : null}
          {cancelledClosure && !isAdmin ? (
            <div className="full camp-execution-action-note-wrap">
              <p className="meta-text camp-execution-action-note">
                This camp was cancelled. Open Finance &amp; Settlement to complete closure billing.
              </p>
              <button
                type="button"
                className="btn secondary btn-sm"
                onClick={() => onStageChange?.('financial')}
              >
                Go to Finance &amp; Settlement
              </button>
            </div>
          ) : null}
          {needsExecutionDetails ? (
            <p className="meta-text camp-execution-action-note full">
              Action required: complete Out Time, Travelled Kms, Patients, Product Count, documents,
              and Consumables Tracking (enter 0 if none used). Save to move to Finance &amp; Settlement.
            </p>
          ) : null}
          {readyForFinance && effectiveStatus !== EXECUTION_STATUS.CAMP_COMPLETED ? (
            <p className="meta-text camp-execution-action-note full">
              All execution details are complete. Save to move this camp to Finance &amp; Settlement.
            </p>
          ) : null}
        </div>

        <CampConsentSummary campId={campId} isAdmin={isAdmin} />

        <div className="camp-execution-tracking-row">
          <CampExecutionDocuments
            docs={docs}
            campId={campId}
            onUploadDocuments={onUploadDocuments}
            onDeleteDocument={onDeleteDocument}
            uploadBusy={uploadBusy}
            disabled={disabled}
          />

          <CampConsumablesUsed
            value={form.consumablesUsed}
            onChange={(rows) => updateField('consumablesUsed', rows)}
            disabled={disabled}
            mappedItems={mappedConsumables}
            patientsScreened={form.patientsCount}
          />
        </div>
      </>
    );
  }

  function renderFinancialStage() {
    const disabled = stageDisabled('financial');
    // Payment Confirm/Hold/Unhold must stay usable even when amount fields are read-only
    // (e.g. finance:write without camps:update — same as Financial-stage bulk actions).
    const paymentActionsDisabled = financialActionBusy;
    const submitted = Boolean(form.submittedToFinanceAt);
    const showHcwBlockers = !submitted && hcwFinanceBlockers.length > 0;
    const lockStandardPayouts = isExecutionCancellationForFinance({ status: campStatus, ...form });

    function updateFinanceAmount(field, raw) {
      if (lockStandardPayouts && (CANCELLATION_LOCKED_PAYOUT_FIELDS.includes(field) || field === 'totalPayout')) return;
      const nextValue = sanitizeFinanceAmountInput(raw);
      const isRevenuePart = FINANCE_REVENUE_PART_FIELDS.includes(field);
      const isPayoutPart = FINANCE_PAYOUT_PART_FIELDS.includes(field);
      if (isRevenuePart || field === 'totalRevenue') {
        revenueAutoSyncRef.current = false;
      }
      if (isRevenuePart || isPayoutPart) {
        const nextForm = { ...form, [field]: nextValue };
        const nextDerived = computeLifecycleDerived(nextForm, { pricing: clientMasterPricing });
        updateFields?.({
          [field]: nextValue,
          ...(isRevenuePart ? { totalRevenue: nextDerived.totalRevenue } : {}),
          ...(isPayoutPart ? { totalPayout: nextDerived.totalPayout } : {}),
        });
        return;
      }
      updateField(field, nextValue);
    }

    return (
      <div className="form-grid">
        {String(form.assignmentNote || '').trim() ? (
          <div className="camp-lifecycle-assignment-note full" role="note">
            <strong>Assignment note</strong>
            <p>{String(form.assignmentNote).trim()}</p>
          </div>
        ) : null}
        {assignedHcwLoading ? (
          <p className="meta-text full">Loading full Contact Directory profile for finance checks…</p>
        ) : null}
        {showHcwBlockers ? (
          <div className="camp-finance-hcw-blockers full">
            <p className="meta-text camp-finance-hcw-blockers-title">
              Complete the payee profile in Contact Directory before submitting to Finance:
            </p>
            <ul className="camp-finance-hcw-blockers-list">
              {hcwFinanceBlockers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            {assignedHcwContact?.name ? (
              <p className="meta-text">
                Assigned HCW: <strong>{assignedHcwContact.name}</strong>
                {' · '}
                <a href="/master-one?scope=document&entity=contacts">Open Contact Directory</a>
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="camp-finance-section full">
          <p className="camp-finance-section__title">Revenue</p>
          <div className="camp-finance-section__row camp-finance-section__row--4">
            <FinanceAmountField
              label="Camp Revenue"
              value={form.campRevenue ?? derived.campRevenue}
              onChange={(v) => updateFinanceAmount('campRevenue', v)}
              disabled={disabled}
            />
            <FinanceAmountField
              label="Travel Revenue"
              value={form.travelRevenue ?? derived.travelRevenue}
              onChange={(v) => updateFinanceAmount('travelRevenue', v)}
              disabled={disabled}
            />
            <FinanceAmountField
              label="Overtime Revenue"
              value={form.overtimeRevenue ?? derived.overtimeRevenue}
              onChange={(v) => updateFinanceAmount('overtimeRevenue', v)}
              disabled={disabled}
            />
            <FinanceAmountField
              label="Other Revenue"
              value={form.otherRevenue ?? derived.otherRevenue}
              onChange={(v) => updateFinanceAmount('otherRevenue', v)}
              disabled={disabled}
            />
          </div>
          {clientMasterPricing ? (
            <p className="meta-text">
              {isCampPartialChargeable(form)
                ? 'Partial — Camp Revenue is manual. '
                : isCampNonChargeable(form)
                  ? 'Non-Chargeable — all revenue is zero. '
                  : 'Defaults from Program Master — '}
              Travel (distance excess)
              {' '}
              {formatFinanceAmountValue(derived.otherRevenueDistance)}
              {' · '}
              Other (patient excess)
              {' '}
              {formatFinanceAmountValue(derived.otherRevenuePatients)}
              {clientMasterPricing.programName || clientMasterPricing.campName
                ? ` · ${[clientMasterPricing.programName, clientMasterPricing.campName].filter(Boolean).join(' / ')}`
                : ''}
              . Other Revenue and amounts can be overridden manually.
            </p>
          ) : (
            <p className="meta-text">
              Link Client Master units (Executed / Cancelled / OT / Patients / KMs) for this client’s division and method to auto-calculate revenue defaults. Amounts stay editable either way.
            </p>
          )}
        </div>

        <div className="camp-finance-section full">
          <p className="camp-finance-section__title">Payout</p>
          <div className="camp-finance-section__row camp-finance-section__row--4">
            <FinanceAmountField
              label="Camp Payout"
              value={form.campAmount}
              onChange={(v) => updateFinanceAmount('campAmount', v)}
              disabled={disabled || lockStandardPayouts}
            />
            <FinanceAmountField
              label="Travel Payout"
              value={form.travelling}
              onChange={(v) => updateFinanceAmount('travelling', v)}
              disabled={disabled || lockStandardPayouts}
            />
            <FinanceAmountField
              label="Overtime Payout"
              value={form.overtimeExpense}
              onChange={(v) => updateFinanceAmount('overtimeExpense', v)}
              disabled={disabled || lockStandardPayouts}
            />
            <FinanceAmountField
              label="Other Payouts"
              value={form.otherExpenses}
              onChange={(v) => updateFinanceAmount('otherExpenses', v)}
              disabled={lockStandardPayouts ? false : disabled}
            />
          </div>
          {lockStandardPayouts ? (
            <p className="meta-text">
              Camp, Travel, and Overtime payouts are locked when execution is Cancelled by Tylo or Cancelled by Client. Other Payouts stays editable for all users.
            </p>
          ) : null}
        </div>

        <div className="camp-finance-section full">
          <p className="camp-finance-section__title">Summary</p>
          <div className="camp-finance-section__row camp-finance-section__row--4">
            <FinanceAmountField
              label="Total Revenue"
              value={form.totalRevenue ?? derived.totalRevenue}
              onChange={(v) => updateFinanceAmount('totalRevenue', v)}
              disabled={disabled}
            />
            <FinanceAmountField
              label="Total Payout"
              value={form.totalPayout ?? derived.totalPayout}
              onChange={(v) => updateFinanceAmount('totalPayout', v)}
              disabled={disabled || lockStandardPayouts}
            />
            <ReadOnlyField
              label="Net Contribution"
              value={formatFinanceAmountValue(
                Math.round((
                  (Number(form.totalRevenue ?? derived.totalRevenue) || 0)
                  - (Number(form.totalPayout ?? derived.totalPayout) || 0)
                ) * 100) / 100,
              )}
            />
            <ReadOnlyField
              label="Payment Check"
              value={financialWorkflowStatus(form).label}
            />
          </div>
        </div>

        {!submitted && form.financePaymentStatus !== 'paid' ? (
          <div className="full camp-finance-payment-actions">
            <div className="camp-finance-payment-actions__header">
              <h4 className="camp-finance-section__title">Payment actions</h4>
              <p className="meta-text">
                Status: <strong>{financialWorkflowStatus(form).label}</strong>
              </p>
            </div>

            {form.paymentSubmitStatus === 'payment_hold' ? (
              <div className="camp-finance-payment-actions__group">
                <label className="camp-finance-remark-field">
                  Unhold Remark
                  <CampFormInput
                    value={form.paymentRemark || ''}
                    onChange={(e) => updateField('paymentRemark', e.target.value)}
                    disabled={paymentActionsDisabled || !onReleaseHold}
                    placeholder="Required when releasing Hold"
                  />
                </label>
                <div className="camp-finance-payment-actions__buttons">
              <button
                type="button"
                    className="btn secondary"
                    disabled={paymentActionsDisabled || !onReleaseHold}
                    onClick={() => onReleaseHold?.(form.paymentRemark)}
                  >
                    Unhold
              </button>
                </div>
              </div>
            ) : (
              <div className="camp-finance-payment-actions__group">
                {(form.paymentSubmitStatus === 'payment_not_checked' || !form.paymentSubmitStatus) ? (
                  <div className="camp-finance-payment-actions__buttons">
              <button
                type="button"
                      className="btn"
                      disabled={paymentActionsDisabled || !onConfirmPayment}
                      onClick={() => onConfirmPayment?.()}
                    >
                      Confirm Payment
              </button>
                  </div>
                ) : null}

                <label className="camp-finance-remark-field">
                  Hold Remark
                  <CampFormInput
                    value={form.paymentRemark || ''}
                    onChange={(e) => updateField('paymentRemark', e.target.value)}
                    disabled={paymentActionsDisabled || !onHoldPayment}
                    placeholder="Required when placing on Hold"
                  />
                </label>
                <div className="camp-finance-payment-actions__buttons">
                <button
                  type="button"
                    className="btn secondary"
                    disabled={paymentActionsDisabled || !onHoldPayment}
                  onClick={() => onHoldPayment?.(form.paymentRemark)}
                >
                  Hold
                </button>
                  {showFinanceSubmit ? (
                    <button
                      type="button"
                      className="btn"
                      disabled={!canSubmitFinance || submitFinanceBusy || paymentActionsDisabled}
                      title={!canSubmitFinance && hcwFinanceBlockers.length
                        ? hcwFinanceBlockers.join(' ')
                        : (form.paymentSubmitStatus !== 'payment_confirmed'
                          ? 'Confirm Payment before submitting'
                          : undefined)}
                      onClick={() => onSubmitToFinance?.()}
                    >
                      {submitFinanceBusy ? 'Submitting…' : 'Submit to Finance One'}
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {submitted && (
          <div className="camp-finance-submitted full">
            <p className="meta-text">
              Submitted to Finance One
              {form.submittedToFinanceAt ? ` on ${formatDateTime(form.submittedToFinanceAt)}` : ''}.
              {' '}
              Payment Check: <strong>{financialWorkflowStatus(form).label}</strong>
            </p>
            {form.financePaymentStatus === 'paid' && (
              <p className="meta-text">
                Paid {form.paidAmount ?? 0}
                {form.transactionId ? ` · UTR ${form.transactionId}` : ''}
                {derived.balance != null && derived.balance !== '' ? ` · Balance ${derived.balance}` : ''}
              </p>
            )}
            {campId && onDownloadFinanceExport && (
              <div className="camp-finance-download-actions">
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  disabled={downloadFinanceBusy}
                  onClick={onDownloadFinanceExport}
                >
                  {downloadFinanceBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const panels = {
    request: renderRequestStage,
    assignment: renderAssignmentStage,
    execution: renderExecutionStage,
    financial: renderFinancialStage,
  };
  const renderActivePanel = panels[resolvedActiveStage] || renderRequestStage;

  return (
    <div className="camp-lifecycle-form">
      {requestOnly || hideStepper ? null : (
      <CampLifecycleStepper
        activeStage={resolvedActiveStage}
        campStatus={campStatus}
        reachedLifecycleStage={normalizeLifecycleStage(reachedLifecycleStage, 'request')}
        onSelect={(stage) => {
          const nextStage = normalizeLifecycleStage(stage, resolvedActiveStage);
          if (!canVisitLifecycleStage(reachedLifecycleStage, nextStage)) {
            onValidationError?.('Complete earlier stages before opening this section.');
            return;
          }
          const movingForward = lifecycleStageIndex(nextStage) > lifecycleStageIndex(resolvedActiveStage);
          if (movingForward && resolvedActiveStage === 'request') {
            const requestErrors = validateRequestStageForm(form);
            if (requestErrors.length) {
              onValidationError?.(requestErrors[0]);
              return;
            }
          }
          onStageChange(nextStage);
          }}
        />
      )}
      <CampDeviceAllocatePanel
        camp={{
          ...form,
          _id: campId || form._id,
        }}
        onUpdated={() => {
          // Parent form reloads via standard save/refresh flows; show status from next load.
        }}
      />
      <div className="camp-lifecycle-panel">
        {requestOnly ? renderRequestStage() : renderActivePanel()}
      </div>
    </div>
  );
}
