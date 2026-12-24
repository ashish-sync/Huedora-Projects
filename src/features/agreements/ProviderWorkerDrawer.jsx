import { useEffect, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import { invalidateContactsCaches } from '../../shared/contactsApi.js';
import { openUploadView } from '../../shared/uploadViewUrl.js';
import { validateUploadFile } from '../../shared/importErrors.js';
import { cleanPhone, mobileError, phoneInputValue } from '../../shared/validation.js';
import { usePicklistOptions } from '../../shared/usePicklistOptions.js';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import PersonalDetailFields, { personalDetailsOf } from '../../components/PersonalDetailFields.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import FieldError from '../../components/ui/FieldError.jsx';
import FilePicker from '../../components/ui/FilePicker.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import OtherAwareSelect from '../../components/ui/OtherAwareSelect.jsx';
import QieIndicator from './QieIndicator.jsx';
import WorkerLocationFields from './WorkerLocationFields.jsx';
import { HEALTHCARE_WORKER_PROFESSIONS } from './contactPicklists.js';
import {
  CONTACT_KYC_ACCEPT_ATTR,
  CONTACT_KYC_ACCEPT_EXTENSIONS,
  CONTACT_KYC_HINT,
  CONTACT_KYC_MAX_BYTES,
} from './contactKycUpload.js';

const detailsOf = (worker) => ({
  name: worker?.name || '',
  mobile: cleanPhone(worker?.contact || worker?.mobile || ''),
  profession: worker?.profession || '',
  ...personalDetailsOf(worker),
  pinCode: worker?.pinCode || '',
  // The provider's city only stands in on the list; it is not this person's own.
  city: worker?.locationFromProvider ? '' : worker?.city || '',
  state: worker?.locationFromProvider ? '' : worker?.state || '',
});

/**
 * One healthcare worker who works through a Service Provider. Saves only this person, never the
 * rest of the provider's people. Aadhaar, PAN and bank details stay on the provider's own record.
 * @param {object|null} worker the directory row to edit; null adds a new person
 * @param {string} providerId provider chosen beforehand, for a new person
 */
export default function ProviderWorkerDrawer({ open, worker = null, providerId = '', onClose, onSaved, onOpenQieReport }) {
  const [saved, setSaved] = useState(detailsOf(null));
  const [form, setForm] = useState(detailsOf(null));
  const [provider, setProvider] = useState('');
  const [providers, setProviders] = useState([]);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Set once a new person is saved, so a retry after a failed upload never adds them twice.
  const addedRef = useRef(null);
  const editing = Boolean(worker);
  const { options: professionOptions } = usePicklistOptions(
    'contact.profession.healthcareWorker',
    HEALTHCARE_WORKER_PROFESSIONS,
  );

  useEffect(() => {
    if (!open) return;
    const details = detailsOf(worker);
    addedRef.current = null;
    setSaved(details);
    setForm(details);
    setProvider(String(worker?.serviceProviderContactId || providerId || ''));
    setFile(null);
    setError('');
    setConfirmDiscard(false);
  }, [open, worker, providerId]);

  useEffect(() => {
    if (!open || editing) return;
    api('/contacts/providers')
      .then((res) => setProviders(res.data || []))
      .catch((err) => setError(err.message));
  }, [open, editing]);

  if (!open) return null;

  const dirty = Boolean(file) || Object.keys(saved).some((key) => form[key] !== saved[key]);
  const close = () => {
    if (busy) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  };
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));
  const mobileWarning = form.mobile.length >= 10 ? mobileError(form.mobile) : '';

  const chooseFile = (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    const problem = validateUploadFile(picked, {
      maxBytes: CONTACT_KYC_MAX_BYTES,
      acceptExt: CONTACT_KYC_ACCEPT_EXTENSIONS,
      label: 'Educational Certificate',
    });
    setError(problem || '');
    if (!problem) setFile(picked);
  };

  const save = async (event) => {
    event.preventDefault();
    const problem = (!provider && 'Choose the Service Provider this person is associated with')
      || (!form.name.trim() && 'Full Name is required')
      || mobileError(form.mobile)
      || (form.pinCode && form.pinCode.length !== 6 && 'PIN Code must be 6 digits');
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const base = `/contacts/${provider}/workers`;
      let workerId = worker?.workerId || addedRef.current;
      const changed = Object.keys(saved).some((key) => form[key] !== saved[key]);
      if (workerId && changed) {
        await api(`${base}/${encodeURIComponent(workerId)}`, { method: 'PATCH', body: { ...form, expected: saved } });
      } else if (!workerId) {
        const res = await api(base, { method: 'POST', body: form });
        workerId = res.data.workerId;
        addedRef.current = workerId;
      }
      setSaved(form);
      if (file) {
        const upload = new FormData();
        upload.append('file', file);
        upload.append('docType', 'employee_educational_qualification');
        upload.append('employeeId', workerId);
        try {
          await api(`/contacts/${provider}/kyc-document`, { method: 'POST', body: upload });
        } catch (err) {
          invalidateContactsCaches();
          throw new Error(`Details are saved, but the certificate was not: ${err.message}`);
        }
      }
      invalidateContactsCaches();
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const certificateUrl = worker?.educationalQualificationUrl || '';
  return (
    <>
      <FormShell
        variant="compact-drawer"
        open
        onClose={close}
        title={editing ? worker.name || 'Healthcare worker' : 'Add healthcare worker'}
        kicker={editing ? `Associated with ${worker.serviceProviderName}` : 'With a Service Provider'}
        editing={editing}
        closeDisabled={busy}
        labelledBy="cd-worker-heading"
        asForm
        formProps={{ onSubmit: save, noValidate: true }}
        footer={(
          <>
            <Button variant="secondary" size="compact" type="button" onClick={close} disabled={busy}>Cancel</Button>
            <Button variant="primary" size="compact" type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Add to directory'}
            </Button>
          </>
        )}
      >
        {error ? (
          <div className="cd-drawer-error"><FeedbackBanner variant="error">{error}</FeedbackBanner></div>
        ) : null}
        <div className="cd-worker-fields">
          {editing ? null : (
            <div className="field">
              <label htmlFor="cd-worker-provider">Service Provider *</label>
              <AdaptiveSelect
                id="cd-worker-provider"
                value={provider}
                disabled={busy || Boolean(addedRef.current)}
                onChange={(e) => setProvider(e.target.value)}
              >
                <option value="">Select provider…</option>
                {providers.map((p) => <option key={p._id} value={String(p._id)}>{p.name}</option>)}
              </AdaptiveSelect>
            </div>
          )}
          <div className="field">
            <label htmlFor="cd-worker-name">Full Name *</label>
            <input id="cd-worker-name" value={form.name} disabled={busy} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="cd-worker-mobile">Contact Number *</label>
            <input
              id="cd-worker-mobile"
              inputMode="numeric"
              placeholder="10-digit mobile"
              value={form.mobile}
              disabled={busy}
              aria-invalid={mobileWarning ? true : undefined}
              onChange={(e) => set({ mobile: phoneInputValue(e.target.value) })}
            />
            <FieldError message={mobileWarning} />
          </div>
          <div className="field">
            <label htmlFor="cd-worker-role">Profession / Role</label>
            <OtherAwareSelect
              id="cd-worker-role"
              picklistKey="contact.profession.healthcareWorker"
              source="contact-directory"
              options={professionOptions}
              value={form.profession}
              disabled={busy}
              onChange={(e) => set({ profession: e.target.value })}
            />
          </div>
          <PersonalDetailFields value={form} paused={worker?.greetingsPaused} onChange={set} disabled={busy} />
          <WorkerLocationFields
            value={form}
            onChange={set}
            disabled={busy}
            providerCity={worker?.locationFromProvider ? worker.city : ''}
          />
          <div className="field cd-doc-field">
            <div className="cd-doc-head">
              <label>Educational Certificate</label>
              <div className="cd-doc-head-actions">
                <QieIndicator url={certificateUrl} summary={worker?.educationalQie} tyloCertified={Boolean(worker?.tyloCertified)} onOpen={onOpenQieReport} />
                {certificateUrl ? (
                  <button
                    type="button"
                    className="cd-doc-view"
                    onClick={() => openUploadView(certificateUrl).catch((err) => setError(err.message))}
                  >
                    View
                  </button>
                ) : null}
              </div>
            </div>
            <div className={`cd-doc-slot${file || certificateUrl ? ' is-attached' : ''}`}>
              <FilePicker
                className="cd-doc-picker"
                accept={CONTACT_KYC_ACCEPT_ATTR}
                disabled={busy}
                buttonLabel={file || certificateUrl ? 'Replace' : 'Upload'}
                emptyLabel={file ? file.name : certificateUrl ? 'File on record' : 'Choose file'}
                onChange={chooseFile}
              />
            </div>
            <p className="cd-form-hint">{CONTACT_KYC_HINT}</p>
          </div>
          <p className="cd-form-hint">
            Aadhaar, PAN, bank details and payments stay with the Service Provider.
          </p>
        </div>
      </FormShell>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard Unsaved Changes?"
        message="You have unsaved changes for this person. Are you sure you want to discard them?"
        confirmLabel="Discard changes"
        confirmVariant="danger"
        onConfirm={onClose}
        onCancel={() => setConfirmDiscard(false)}
      />
    </>
  );
}
