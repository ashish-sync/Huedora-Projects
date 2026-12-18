import { useCallback, useEffect, useState } from 'react';
import ModalShell from '../../components/ui/ModalShell.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { formatDateTime } from '../../shared/dateFormat.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';

/** Super Admin view of soft-deleted contacts, with Restore. */
export default function DeletedContactsDialog({ open, onClose, onRestored }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      const res = await api(`/contacts/deleted${params.toString() ? `?${params}` : ''}`);
      setRows(res.data || []);
      setTotal(res.meta?.total ?? (res.data || []).length);
    } catch (e) {
      setError(e.message || 'Could not load deleted contacts');
    } finally {
      setLoading(false);
    }
  }, [debouncedQ]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) {
      setMessage('');
      setQ('');
    }
  }, [open]);

  const restore = async () => {
    if (!restoreTarget) return;
    setRestoreBusy(true);
    setError('');
    setMessage('');
    try {
      await api(`/contacts/${restoreTarget._id}/restore`, { method: 'POST', body: {} });
      setMessage(`${restoreTarget.name || 'Contact'} restored to the Contact Directory, with their documents and camp links.`);
      setRestoreTarget(null);
      onRestored?.();
      await load();
    } catch (e) {
      setError(e.message || 'Could not restore contact');
      setRestoreTarget(null);
    } finally {
      setRestoreBusy(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <ModalShell open={open} onClose={onClose} title="Deleted contacts" panelClassName="modal-card modal-card--lg cd-deleted-dialog">
        <div className="cd-deleted-body">
          <p className="muted cd-deleted-intro">
            Deleted contacts keep their documents and camp history. Restoring one puts it back in the
            Contact Directory exactly as it was.
          </p>
          {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
          {message ? <FeedbackBanner variant="success">{message}</FeedbackBanner> : null}
          <input
            className="field-input"
            type="search"
            placeholder="Search name, phone, email, city…"
            aria-label="Search deleted contacts"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="table-wrap cd-deleted-table-wrap">
            <table className="inv-table cd-deleted-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Phone</th>
                  <th>Deleted</th>
                  <th>Deleted by</th>
                  <th>Reason</th>
                  <th className="num">Docs</th>
                  <th className="ilog-actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row._id}>
                    <td>
                      <strong>{row.name || '-'}</strong>
                      {row.city ? <div className="muted">{[row.city, row.state].filter(Boolean).join(', ')}</div> : null}
                    </td>
                    <td>{[row.contactCategory, row.resourceType].filter(Boolean).join(' · ') || '-'}</td>
                    <td className="mono-sm">{row.contact || '-'}</td>
                    <td className="mono-sm">{row.deletedAt ? formatDateTime(row.deletedAt) : '-'}</td>
                    <td>{row.deletedByEmail || '-'}</td>
                    <td className="cd-deleted-reason">{row.deletionReason || '-'}</td>
                    <td className="num">{row.documentCount}</td>
                    <td className="ilog-actions-cell">
                      <button type="button" className="btn secondary btn-compact" onClick={() => setRestoreTarget(row)}>
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
                {!rows.length ? (
                  <tr>
                    <td colSpan={8} className="muted">
                      {loading ? 'Loading…' : debouncedQ ? 'No deleted contacts match.' : 'No deleted contacts.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {total > rows.length ? (
            <p className="muted">Showing the {rows.length} most recently deleted of {total}. Search to narrow down.</p>
          ) : null}
        </div>
      </ModalShell>
      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore contact?"
        message={`Restore “${restoreTarget?.name || 'this contact'}” to the Contact Directory? Their documents, camp assignments and payout details come back with them.`}
        confirmLabel={restoreBusy ? 'Restoring…' : 'Restore'}
        confirmVariant="primary"
        loading={restoreBusy}
        onConfirm={restore}
        onCancel={() => {
          if (!restoreBusy) setRestoreTarget(null);
        }}
      />
    </>
  );
}
