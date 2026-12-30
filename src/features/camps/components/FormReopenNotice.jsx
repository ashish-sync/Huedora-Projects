/** Execution stage: the HCW's Activity Form is locked after they submit it. Staff can unlock it with a reason. */
import { useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { campApi } from '../campOpsApi.js';
import { normalizeExecutionDocType } from '../constants/campLifecycle.js';

const MIN_REASON = 5;

function ReopenDialog({ campId, noSelfie, onReopened, onClose }) {
  const [reason, setReason] = useState(noSelfie ? 'GPS Selfie is missing. Please take it again at the clinic.' : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function reopen() {
    setSaving(true);
    setError('');
    try {
      const res = await campApi.reopenActivityForm(campId, reason.trim());
      onReopened(res.data?.data || res.data);
    } catch (err) {
      setError(err?.message || 'Could not reopen the form. Please try again.');
      setSaving(false);
    }
  }

  return (
    <ConfirmDialog
      open title="Reopen the Activity Form?" confirmLabel="Reopen form" confirmVariant="primary" loading={saving}
      confirmDisabled={reason.trim().length < MIN_REASON} onConfirm={reopen} onCancel={onClose}
    >
      <p>The HCW can correct the form and must submit it again. What they already filled in stays, and so do their first In Time and Out Time.</p>
      <label className="field">
        <span className="field-label">Reason (the HCW sees this)</span>
        <textarea rows={3} maxLength={300} value={reason} disabled={saving} onChange={(e) => { setReason(e.target.value); setError(''); }} />
      </label>
      <p className="muted">A new selfie must be taken at the clinic. If the HCW has already left, add their photo under Execution documents instead.</p>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </ConfirmDialog>
  );
}

export function FormReopenNotice({ camp, campId, disabled = false, onReopened }) {
  const [asking, setAsking] = useState(false);
  const last = (camp.executorFormReopens || []).at(-1);

  if (camp.executorFormStatus !== 'submitted') {
    return (
      <div className="camp-start-time-notice camp-form-reopen">
        <span>
          {`Activity Form reopened on ${formatDateTime(last.at)}${last.byEmail ? ` by ${last.byEmail}` : ''}: “${last.reason}” Waiting for the HCW to submit it again. `}
          Copy the form link with the phone button above and send it to them. It closes 72 hours after the camp starts, or as soon as this camp is completed.
        </span>
      </div>
    );
  }

  const noSelfie = !(camp.executionDocuments || []).some((doc) => normalizeExecutionDocType(doc.docType) === 'gps_selfie');
  return (
    <div className="camp-start-time-notice camp-form-reopen">
      <span>
        {`The HCW submitted the Activity Form${camp.executorSubmittedAt ? ` on ${formatDateTime(camp.executorSubmittedAt)}` : ''}, so it is locked for them.`}
        {noSelfie ? ' The GPS Selfie is missing: add it below, or reopen the form so the HCW can take it again.' : ''}
      </span>
      {disabled ? null : (
        <button type="button" className="btn secondary btn-sm" onClick={() => setAsking(true)}>Reopen form</button>
      )}
      {asking ? (
        <ReopenDialog
          campId={campId}
          noSelfie={noSelfie}
          onClose={() => setAsking(false)}
          onReopened={(result) => { setAsking(false); onReopened(result.camp); }}
        />
      ) : null}
    </div>
  );
}
