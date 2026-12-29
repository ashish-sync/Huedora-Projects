import { useEffect, useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { api } from '../../../shared/api.js';
import { emailCount } from './tabs.js';

const REASON_MIN = 5;

/** Cancels an email on hold, or sends it now. For a client MIS, one programme or the whole MIS. */
export default function EmailHoldDialog({ kind, email, onClose, onDone }) {
  const [wholeMis, setWholeMis] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = email?._id;

  useEffect(() => {
    setWholeMis(false);
    setReason('');
    setError('');
  }, [id, kind]);

  if (!email) return null;
  const cancelling = kind === 'cancel';

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api(`/email-center/deliveries/${id}/${cancelling ? 'cancel' : 'send-now'}`, {
        method: 'POST',
        body: { wholeMis, ...(cancelling ? { reason: reason.trim() } : {}) },
      });
      onDone?.(cancelling
        ? `${emailCount(data.cancelled)} cancelled. Nobody received ${data.cancelled === 1 ? 'it' : 'them'}.${data.tooLate ? ` ${emailCount(data.tooLate)} had already left.` : ''}`
        : `${emailCount(data.released)} on the way.`);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      open
      title={cancelling ? 'Cancel this email?' : 'Send this email now?'}
      message={`“${email.subject}” to ${(email.to || []).join(', ')}. ${cancelling ? 'It will not be sent.' : 'It leaves at once and can no longer be cancelled.'}`}
      confirmLabel={cancelling ? 'Cancel email' : 'Send now'}
      cancelLabel={cancelling ? 'Keep it' : 'Keep waiting'}
      confirmVariant={cancelling ? 'danger' : 'primary'}
      loading={busy}
      confirmDisabled={cancelling && reason.trim().length < REASON_MIN}
      onCancel={onClose}
      onConfirm={confirm}
    >
      {error ? <FeedbackBanner>{error}</FeedbackBanner> : null}
      {email.meta?.runId ? (
        <label className="ecx-check-row">
          <input type="checkbox" checked={wholeMis} disabled={busy} onChange={(e) => setWholeMis(e.target.checked)} />
          <span>Every programme of this MIS that is still waiting</span>
        </label>
      ) : null}
      {cancelling ? (
        <label className="field">
          <span>Reason (at least {REASON_MIN} characters)</span>
          <textarea className="field-input" rows={2} maxLength={500} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
        </label>
      ) : null}
    </ConfirmDialog>
  );
}
