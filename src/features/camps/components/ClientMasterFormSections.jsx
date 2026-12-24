import { useMemo } from 'react';
import FieldError from '../../../components/ui/FieldError.jsx';
import { PhoneField } from '../../../components/ui/PhoneField.jsx';
import { CampNameSelect } from './CampNameSelect';
import { ClientNameSearchInput } from './ClientNameSearchInput';
import { AssignedSystemUserPicker } from './AssignedSystemUserPicker.jsx';
import { SearchableOptionsInput } from './SearchableOptionsInput';
import { ClientMasterConsumablesField } from './ClientMasterConsumablesField.jsx';
import { ProgramFormMasterSelect } from './ProgramFormMasterSelect.jsx';
import { HealthcareWorkerMultiSelect } from './HealthcareWorkerMultiSelect.jsx';
import { normalizeHealthcareWorkers } from '../utils/healthcareWorkers.js';
import { HEALTHCARE_WORKER_PROFESSIONS } from '../../agreements/contactPicklists.js';
import { usePicklistOptions } from '../../../shared/usePicklistOptions.js';
import ClientMasterDeviceMappingPanel from '../../deviceSchedule/ClientMasterDeviceMappingPanel.jsx';

const SERVICE_MODEL_OPTIONS = [
  'HCW Only',
  'Rented',
  'HCW + Device (Light Device)',
  'HCW + Device (Heavy Device)',
];
const HCW_PROFESSION_PICKLIST_KEY = 'contact.profession.healthcareWorker';

function numberInputProps(field, form, updateField, fieldErrors) {
  return {
    type: 'text',
    inputMode: 'numeric',
    value: form[field],
    onChange: (e) => updateField(field, e.target.value.replace(/[^\d]/g, '')),
    className: fieldErrors[field] ? 'input-invalid' : '',
  };
}

export function ClientMasterFormSectionFields({
  sectionId,
  form,
  fieldErrors = {},
  loading = false,
  canCreateCompany = false,
  devices = [],
  devicesError = '',
  onDevicesChange,
  onFieldChange,
  onClientNameChange,
  onSelectRecord,
  onAssignedUsersChange,
  onUploadPortalBrandImage = null,
  onDeletePortalBrandImage = null,
  programCampRequestSlot = null,
  orgOptions = [],
  mappingEditable = false,
}) {
  const updateField = onFieldChange;
  const { options: hcwProfessionOptions } = usePicklistOptions(
    HCW_PROFESSION_PICKLIST_KEY,
    HEALTHCARE_WORKER_PROFESSIONS,
  );
  const selectedHealthcareWorkers = useMemo(
    () => normalizeHealthcareWorkers(form.healthcareWorker),
    [form.healthcareWorker],
  );
  const healthcareWorkerOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const option of [...hcwProfessionOptions, ...selectedHealthcareWorkers]) {
      const label = String(option || '').trim();
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(label);
    }
    return out;
  }, [hcwProfessionOptions, selectedHealthcareWorkers]);

  switch (sectionId) {
    case 'clientInfo':
      return (
        <div className="client-master-client-info-layout">
          <div className="form-grid client-master-section-grid client-master-section-grid--5">
            <label>
              Client Name
              <ClientNameSearchInput
                value={form.clientName}
                error={fieldErrors.clientName}
                onChange={onClientNameChange}
                onSelectRecord={onSelectRecord}
                requireExistingClient={!canCreateCompany}
              />
              {!canCreateCompany ? (
                <small className="meta-text">Select an existing company. You cannot create new companies.</small>
              ) : null}
            </label>
            <label>
              Client Code
              <input
                value={form.clientCode}
                onChange={(e) => updateField('clientCode', e.target.value.toUpperCase())}
                placeholder={canCreateCompany ? 'Optional — auto-generated if new Client' : 'Filled when you select a company'}
                readOnly={!canCreateCompany}
                className={fieldErrors.clientCode ? 'input-invalid' : ''}
              />
              <FieldError message={fieldErrors.clientCode} />
            </label>
            <label>
              Biller Organisation
              <select
                value={form.billerOrgProfileId || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const match = (orgOptions || []).find(
                    (org) => String(org._id || org.id) === String(nextId),
                  );
                  updateField('billerOrgProfileId', nextId);
                  updateField('billerOrgName', match?.name || match?.legalName || '');
                }}
                className={fieldErrors.billerOrgProfileId ? 'input-invalid' : ''}
              >
                <option value="">Select organisation…</option>
                {(orgOptions || []).map((org) => {
                  const id = String(org._id || org.id || '');
                  return (
                    <option key={id} value={id}>
                      {org.name || org.legalName || id}
                      {org.isDefault ? ' (default)' : ''}
                    </option>
                  );
                })}
              </select>
              <FieldError message={fieldErrors.billerOrgProfileId} />
            </label>
            <label>
              Display Name
              <input
                value={form.displayName}
                onChange={(e) => updateField('displayName', e.target.value)}
                placeholder="Shown next to brand image in Client One header"
                className={fieldErrors.displayName ? 'input-invalid' : ''}
              />
              <FieldError message={fieldErrors.displayName} />
            </label>
            <label>
              Status
              <select
                value={form.isActive ? 'active' : 'inactive'}
                onChange={(e) => updateField('isActive', e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>
        </div>
      );

    case 'program':
      return (
        <div className="client-master-program-layout">
          <div className="client-master-program-row client-master-program-row--5">
            <label>
              Division / Therapy
              <input
                value={form.programName}
                onChange={(e) => updateField('programName', e.target.value)}
                placeholder="e.g. Viva BMD Camps, Ortreso"
                className={fieldErrors.programName ? 'input-invalid' : ''}
              />
              <FieldError message={fieldErrors.programName} />
            </label>
            <label>
              Method
              <CampNameSelect
                value={form.campName}
                onChange={(value) => updateField('campName', value)}
                error={fieldErrors.campName}
              />
            </label>
            <label>
              Service Model
              <SearchableOptionsInput
                value={form.campType}
                onChange={(value) => updateField('campType', value)}
                options={SERVICE_MODEL_OPTIONS}
                placeholder="e.g. HCW + Device (Light Device)"
                groupLabel="Service models"
                error={fieldErrors.campType}
              />
            </label>
            <label>
              Camp Duration
              <input
                value={form.campDuration}
                onChange={(e) => updateField('campDuration', e.target.value)}
                placeholder="4:00"
                className={fieldErrors.campDuration ? 'input-invalid' : ''}
              />
              <FieldError message={fieldErrors.campDuration} />
            </label>
            <HealthcareWorkerMultiSelect
              id="client-master-hcw-select"
              label="Healthcare Worker"
              options={healthcareWorkerOptions}
              value={selectedHealthcareWorkers}
              disabled={loading}
              error={fieldErrors.healthcareWorker}
              applyOnOutsideClick
              onChange={(next) => updateField('healthcareWorker', next)}
            />
          </div>

          <div
            className="client-master-program-row client-master-program-row--5 client-master-program-row--forms"
            data-program-forms-row="true"
          >
            <ProgramFormMasterSelect
              purpose="request"
              className="client-master-program-form-select"
              value={form.formMasterId || ''}
              formName={form.formMasterName || ''}
              disabled={loading}
              error={fieldErrors.formMasterId}
              onChange={({ formMasterId, formMasterName }) => {
                updateField('formMasterId', formMasterId);
                updateField('formMasterName', formMasterName);
              }}
            />
            <div className="client-master-program-camp-request">
              {programCampRequestSlot}
            </div>
            <ProgramFormMasterSelect
              purpose="activity"
              className="client-master-program-form-select"
              hint="With Digital Consent on, its extra fields are the test values the HCW enters for each patient."
              value={form.activityFormMasterId || ''}
              formName={form.activityFormMasterName || ''}
              disabled={loading}
              error={fieldErrors.activityFormMasterId}
              onChange={({ formMasterId, formMasterName }) => {
                updateField('activityFormMasterId', formMasterId);
                updateField('activityFormMasterName', formMasterName);
              }}
            />
            <div className="client-master-program-device">
              <ClientMasterDeviceMappingPanel
                value={devices}
                error={devicesError}
                disabled={!mappingEditable || loading || Boolean(devicesError)}
                onChange={onDevicesChange}
              />
            </div>
          </div>

          <label className="client-master-digital-consent">
            <input
              type="checkbox"
              checked={form.digitalConsent === true}
              disabled={loading}
              onChange={(e) => updateField('digitalConsent', e.target.checked)}
            />
            <span>
              Digital consent and patient entry on the HCW link
              <small>The doctor (or another person) and every patient agree by WhatsApp code or signed paper form before the camp can be submitted. A doctor’s consent by code covers this client’s camps for 12 months.</small>
            </span>
          </label>
          {form.digitalConsent === true ? (
            <label className="client-master-test-report">
              Copy of each patient’s test report
              <select value={form.testReport || 'optional'} disabled={loading} onChange={(e) => updateField('testReport', e.target.value)}>
                <option value="off">Not collected</option>
                <option value="optional">Optional</option>
                <option value="required">Required</option>
              </select>
              <small>Changes here and in the Activity Form apply to camps that have not started. A camp starts when the worker first saves something on its form.</small>
            </label>
          ) : null}
        </div>
      );

    case 'spoc':
      return (
        <div className="client-master-spoc-layout">
          <label className="client-master-spoc-field client-master-spoc-field--timeline">
            Booking Notice
            <input
              value={form.requestTimeline}
              onChange={(e) => updateField('requestTimeline', e.target.value)}
              placeholder="Minimum 18 working hours"
              className={fieldErrors.requestTimeline ? 'input-invalid' : ''}
            />
            <FieldError message={fieldErrors.requestTimeline} />
          </label>
          <label className="client-master-spoc-field client-master-spoc-field--name">
            SPOC Name
            <input
              value={form.spocName}
              onChange={(e) => updateField('spocName', e.target.value)}
              className={fieldErrors.spocName ? 'input-invalid' : ''}
            />
            <FieldError message={fieldErrors.spocName} />
          </label>
          <label className="client-master-spoc-field client-master-spoc-field--assigned">
            Assigned User Login Emails
            <AssignedSystemUserPicker
              value={form.assignedUserEmails}
              onChange={onAssignedUsersChange || ((next) => onFieldChange('assignedUserEmails', next))}
              error={fieldErrors.assignedUserEmails}
            />
            <FieldError message={fieldErrors.assignedUserEmails} />
          </label>
          <PhoneField
            className="client-master-spoc-field client-master-spoc-field--number"
            label="SPOC Number"
            value={form.spocNumber}
            onChange={(value) => updateField('spocNumber', value)}
            error={fieldErrors.spocNumber}
          />
          <label className="client-master-spoc-field client-master-spoc-field--email">
            SPOC Email Address
            <input
              value={form.spocEmail}
              onChange={(e) => updateField('spocEmail', e.target.value)}
              placeholder="spoc@client.com, ops@client.com"
              title="Comma-separated SPOC email addresses"
              className={fieldErrors.spocEmail ? 'input-invalid' : ''}
            />
            <FieldError message={fieldErrors.spocEmail} />
          </label>
        </div>
      );

    case 'commercial':
      return (
        <div className="client-master-commercial-layout">
          <label className="client-master-commercial-field client-master-commercial-field--executed">
            Executed Camp Unit
            <input {...numberInputProps('executedCampUnit', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.executedCampUnit} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--cancelled">
            Cancelled Camp Unit
            <input {...numberInputProps('cancelledCampUnit', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.cancelledCampUnit} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--ot">
            OT Unit
            <input {...numberInputProps('otUnit', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.otUnit} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--min-patient">
            Min. Patient Covered
            <input {...numberInputProps('minimumPatientCovered', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.minimumPatientCovered} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--min-kms">
            Min. Kms Covered
            <input {...numberInputProps('minimumKmsCovered', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.minimumKmsCovered} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--ext-patient">
            Ext. Patient Unit
            <input {...numberInputProps('extPatientUnit', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.extPatientUnit} />
          </label>
          <label className="client-master-commercial-field client-master-commercial-field--kms-unit">
            Kms Unit
            <input {...numberInputProps('kmsUnit', form, updateField, fieldErrors)} />
            <FieldError message={fieldErrors.kmsUnit} />
          </label>
          <div className="client-master-commercial-consumables">
            <ClientMasterConsumablesField
              value={form.mappedConsumables}
              onChange={(value) => updateField('mappedConsumables', value)}
            />
          </div>
        </div>
      );

    default:
      return null;
  }
}
