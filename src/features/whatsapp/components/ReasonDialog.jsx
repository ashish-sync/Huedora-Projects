import { useEffect, useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';

const MIN = 5;

/** Asks for a short reason, which is kept in the audit log. */
export default function ReasonDialog({ request, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [request]);
  return (
    <ConfirmDialog
      open={Boolean(request)}
      title={request?.title}
      message={request?.message}
      confirmLabel={request?.confirmLabel}
      confirmVariant="primary"
      confirmDisabled={reason.trim().length < MIN}
      onCancel={onCancel}
      onConfirm={() => onConfirm(reason.trim())}
    >
      <label className="wa-field">
        <span>Reason</span>
        <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="At least 5 characters" />
      </label>
    </ConfirmDialog>
  );
}
