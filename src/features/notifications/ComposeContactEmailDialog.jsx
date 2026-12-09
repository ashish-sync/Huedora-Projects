import { useEffect, useId, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { api } from '../../shared/api.js';

/**
 * Compose and send a direct email via Email Centre to a contact / document party.
 */
export default function ComposeContactEmailDialog({
  open,
  onClose,
  recipient = null,
  onSent,
}) {
  const titleId = useId();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const to = String(recipient?.email || '').trim();
  const name = String(recipient?.name || '').trim();

  useEffect(() => {
    if (!open) return;
    setSubject('');
    setMessage('');
    setError('');
    setBusy(false);
  }, [open, recipient?.email, recipient?.contactId, recipient?.agreementId]);

  if (!open) return null;

  const canSend = Boolean(to) && subject.trim() && message.trim() && !busy;

  const handleSend = async () => {
    if (!canSend) return;
    setBusy(true);
    setError('');
    try {
      const res = await api('/email-center/compose', {
        method: 'POST',
        body: {
          to,
          subject: subject.trim(),
          message: message.trim(),
          recipientName: name || to,
          contactId: recipient?.contactId || '',
          agreementId: recipient?.agreementId || '',
          source: recipient?.source || 'contact-directory',
          processNow: true,
        },
      });
      const data = res.data || {};
      onSent?.(data);
      onClose?.();
    } catch (e) {
      setError(e.message || 'Could not send email');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={() => {
        if (!busy) onClose?.();
      }}
      title="Send email"
      titleId={titleId}
      panelClassName="modal-card compose-contact-email-dialog"
      closeOnOverlayClick={!busy}
    >
      <p className="muted compose-contact-email-dialog__lede">
        Sends through Email Centre using the contact email on file.
      </p>

      <div className="compose-contact-email-dialog__to">
        <span className="compose-contact-email-dialog__to-label">To</span>
        <strong className="compose-contact-email-dialog__to-value">
          {name ? `${name} <${to}>` : to || 'No email on this contact'}
        </strong>
      </div>

      {!to ? (
        <p className="error-text" role="alert">
          Add an email on the contact before sending.
        </p>
      ) : null}

      <Input
        label="Subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        required
        disabled={busy || !to}
        placeholder="Short subject line"
      />

      <label className="field">
        <span>Message</span>
        <textarea
          className="field-input"
          rows={7}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={busy || !to}
          placeholder="Write your message…"
          required
        />
      </label>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <div className="compose-contact-email-dialog__actions">
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" loading={busy} disabled={!canSend} onClick={handleSend}>
          Send email
        </Button>
      </div>
    </ModalShell>
  );
}
