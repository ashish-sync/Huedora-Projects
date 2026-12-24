import { useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';

function ImpactList({ groups, tone }) {
  return (
    <div className={`cd-delete-impact cd-delete-impact--${tone}`}>
      {groups.map((group) => (
        <section key={group.code} className="cd-delete-impact-group">
          <strong>
            {group.label} ({group.count})
          </strong>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>{item.label}</li>
            ))}
            {group.count > group.items.length ? (
              <li className="muted">and {group.count - group.items.length} more</li>
            ) : null}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * Delete a Contact Directory record safely:
 * 1. ask the server what the delete would affect,
 * 2. blockers (unpaid payouts, devices in custody) → explain and stop,
 * 3. warnings (upcoming camps, open agreements, provider workers) → must be acknowledged,
 * 4. then the usual mandatory deletion remark.
 */
export default function ContactDeleteFlow({ contact, onCancel, onDeleted }) {
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = contact?._id;
  // Someone who works through a provider is removed from that provider's list only.
  const url = contact?.rowType === 'worker'
    ? `/contacts/${contact.serviceProviderContactId}/workers/${encodeURIComponent(contact.workerId)}`
    : `/contacts/${id}`;
  const name = contact?.name || 'this contact';

  useEffect(() => {
    let cancelled = false;
    setCheck(null);
    setError('');
    setAck(false);
    if (!id) return undefined;
    api(`${url}/deletion-check`)
      .then((res) => {
        if (!cancelled) setCheck(res.data || { blockers: [], warnings: [] });
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || 'Could not check what this delete affects');
      });
    return () => {
      cancelled = true;
    };
  }, [id, url]);

  if (!id) return null;

  if (error) {
    return (
      <ConfirmDialog
        open
        title="Can't check this contact"
        message={`${error}. Nothing was deleted.`}
        confirmLabel="Close"
        confirmVariant="primary"
        onConfirm={onCancel}
        onCancel={onCancel}
      />
    );
  }

  if (!check) {
    return (
      <ConfirmDialog
        open
        title="Delete contact?"
        message={`Checking camps, payouts and devices linked to ${name}…`}
        confirmLabel="Delete contact"
        confirmDisabled
        loading
        onCancel={onCancel}
      />
    );
  }

  if (check.blockers?.length) {
    return (
      <ConfirmDialog
        open
        title="This contact can't be deleted yet"
        message={`${name} still has work that depends on their Contact Directory record. Settle these first, then try again.`}
        confirmLabel="Close"
        confirmVariant="primary"
        onConfirm={onCancel}
        onCancel={onCancel}
      >
        <ImpactList groups={check.blockers} tone="block" />
      </ConfirmDialog>
    );
  }

  const warnings = check.warnings || [];

  const confirm = async (deletionReason) => {
    setBusy(true);
    setError('');
    try {
      await api(`${url}/delete`, {
        method: 'POST',
        body: { ...deletionReasonBody(deletionReason), confirmWarnings: warnings.length > 0 },
      });
      onDeleted?.(contact);
    } catch (e) {
      setError(e.message || 'Could not delete contact');
    } finally {
      setBusy(false);
    }
  };

  return (
    <DeleteConfirmDialog
      open
      title="Delete contact?"
      message={contact.rowType === 'worker'
        ? `Remove “${name}” from the people associated with ${contact.serviceProviderName}? Their certificate and camp history are kept. To bring them back, add them again with the same name and number.`
        : `Remove “${name}” from the Contact Directory? Their documents and camp history are kept, and a Super Admin can restore them later from Deleted contacts.`}
      confirmLabel="Delete contact"
      confirmVariant="danger"
      loading={busy}
      confirmBlocked={warnings.length > 0 && !ack}
      details={
        warnings.length ? (
          <>
            <ImpactList groups={warnings} tone="warn" />
            <label className="cd-delete-ack">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              <span>I understand these will lose their link to {name}.</span>
            </label>
          </>
        ) : null
      }
      onConfirm={confirm}
      onCancel={() => {
        if (!busy) onCancel?.();
      }}
    />
  );
}
