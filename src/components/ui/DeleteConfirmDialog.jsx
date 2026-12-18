import { useEffect, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';

export const DELETION_REASON_MIN_LEN = 5;
export const DELETION_REASON_MAX_LEN = 500;

/**
 * Mandatory deletion remark dialog for user-initiated Delete / Remove / Archive.
 * Confirm stays disabled until deletionReason meets length rules.
 */
export default function DeleteConfirmDialog({
  open = false,
  title = 'Confirm deletion',
  message = 'This action soft-deletes the record. A deletion remark is required for the audit trail.',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  confirmVariant = 'danger',
  loading = false,
  reasonLabel = 'Deletion remark',
  reasonPlaceholder = 'Why is this being deleted?',
  onConfirm,
  onCancel,
  /** Optional content shown above the remark (e.g. what else the delete affects). */
  details = null,
  /** Keeps Delete disabled (e.g. until the user acknowledges warnings). */
  confirmBlocked = false,
}) {
  const [deletionReason, setDeletionReason] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) {
      setDeletionReason('');
      setTouched(false);
    }
  }, [open]);

  const trimmed = deletionReason.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < DELETION_REASON_MIN_LEN;
  const tooLong = trimmed.length > DELETION_REASON_MAX_LEN;
  const valid = trimmed.length >= DELETION_REASON_MIN_LEN && !tooLong;
  const showError = touched && (!trimmed || tooShort || tooLong);

  const errorText = !trimmed
    ? 'Deletion remark is required'
    : tooShort
      ? `Enter at least ${DELETION_REASON_MIN_LEN} characters`
      : tooLong
        ? `Keep under ${DELETION_REASON_MAX_LEN} characters`
        : '';

  const handleConfirm = () => {
    setTouched(true);
    if (!valid || loading || confirmBlocked) return;
    onConfirm?.(trimmed);
  };

  return (
    <ConfirmDialog
      open={open}
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      confirmVariant={confirmVariant}
      loading={loading}
      confirmDisabled={!valid || confirmBlocked}
      onConfirm={handleConfirm}
      onCancel={loading ? undefined : onCancel}
    >
      {details}
      <div className="field delete-confirm-reason">
        <label htmlFor="tylo-deletion-reason">
          {reasonLabel}
          <span className="field-required" aria-hidden="true"> *</span>
        </label>
        <textarea
          id="tylo-deletion-reason"
          className="field-input"
          rows={3}
          value={deletionReason}
          disabled={loading}
          placeholder={reasonPlaceholder}
          maxLength={DELETION_REASON_MAX_LEN}
          aria-required="true"
          aria-invalid={showError}
          onChange={(e) => setDeletionReason(e.target.value)}
          onBlur={() => setTouched(true)}
        />
        {showError ? <p className="field-error">{errorText}</p> : null}
        <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.75rem' }}>
          {trimmed.length}/{DELETION_REASON_MAX_LEN}
        </p>
      </div>
    </ConfirmDialog>
  );
}

/** Body payload for delete APIs — standardized field name. */
export function deletionReasonBody(deletionReason) {
  return { deletionReason: String(deletionReason || '').trim() };
}
