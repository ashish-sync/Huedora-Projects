import { useCallback, useEffect, useMemo, useState } from 'react';
import { SendHorizontal, Trash2, Undo2, X } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../../components/ui/DeleteConfirmDialog.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import RowActions from '../../../components/ui/RowActions.jsx';
import { api } from '../../../shared/api.js';
import { formatDateTime, formatTime } from '../../../shared/dateFormat.js';
import { useDebouncedValue } from '../../../shared/useDebouncedValue.js';
import EmailCorrectionDialog, { correctionMessage } from './EmailCorrectionDialog.jsx';
import EmailHoldDialog from './EmailHoldDialog.jsx';
import {
  canCorrect,
  isHeld,
  previewEmailHtml,
  DELIVERY_STATUSES,
  clearableGroups,
  deleteWarning,
  deliveryRecipients,
  deliveryStatusLabel,
  deliveryStatusTone,
  deliveryTitle,
  emailCount,
  filterDeliveries,
} from './tabs.js';
import CloseButton from '../../../components/ui/CloseButton.jsx';

function StatusBadge({ row }) {
  const { status } = row;
  if (isHeld(row)) return <span className="badge tone-warn">On hold</span>;
  if (status === 'sent' && row.correctedAt) return <span className="badge tone-neutral">Sent, corrected</span>;
  return <span className={`badge tone-${deliveryStatusTone(status)}`}>{deliveryStatusLabel(status)}</span>;
}

export function DeliveryDetailDialog({ row, onClose, actions = [] }) {
  const [view, setView] = useState('email');
  useEffect(() => setView('email'), [row?._id]);
  if (!row) return null;
  const facts = [
    ['Status', <StatusBadge key="s" row={row} />],
    ['To', deliveryRecipients(row).join(', ') || 'None'],
    row.cc?.length ? ['Cc', row.cc.join(', ')] : null,
    ['Template', row.templateCode || 'None'],
    ['Rule', row.triggerCode || 'Sent directly'],
    ['Tries', `${row.attempts || 0} of ${row.maxAttempts || 3}`],
    ['Created', formatDateTime(row.createdAt)],
    row.sentAt ? ['Sent', formatDateTime(row.sentAt)] : null,
    row.cancelReason ? ['Cancelled because', row.cancelReason] : null,
    row.correctionReason ? ['Corrected because', row.correctionReason] : null,
    row.nextAttemptAt && row.nextAttemptAt < '9999' && row.status !== 'sent' ? [isHeld(row) ? 'Leaves at' : 'Next try', formatDateTime(row.nextAttemptAt)] : null,
  ].filter(Boolean);

  return (
    <ModalShell open onClose={onClose} titleId="ecx-delivery-title" panelClassName="modal-card ecx-detail">
      <header className="ecx-detail__head">
        <h2 id="ecx-delivery-title" className="ecx-ellipsis">{deliveryTitle(row)}</h2>
        <CloseButton onClick={onClose} />
      </header>
      {row.lastError ? <FeedbackBanner variant="error">{row.lastError}</FeedbackBanner> : null}
      <dl className="ecx-facts">
        {facts.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {(row.html || row.text) && (
        <>
          <div className="ecx-segmented" role="tablist" aria-label="Email body">
            {row.html ? (
              <button type="button" role="tab" aria-selected={view === 'email'} className={view === 'email' ? 'is-active' : ''} onClick={() => setView('email')}>{row.status === 'sent' ? 'As sent' : 'Email'}</button>
            ) : null}
            {row.text ? (
              <button type="button" role="tab" aria-selected={view === 'text' || !row.html} className={view === 'text' || !row.html ? 'is-active' : ''} onClick={() => setView('text')}>Plain text</button>
            ) : null}
          </div>
          {view === 'email' && row.html ? (
            <iframe className="ecx-email-frame" title="Email as sent" sandbox="" srcDoc={previewEmailHtml(row.html)} />
          ) : (
            <pre className="ecx-pre">{row.text}</pre>
          )}
        </>
      )}
      <footer className="ecx-detail__foot">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        {actions.map(({ label, danger, onClick }) => (
          <Button key={label} variant={danger ? 'danger' : 'primary'} onClick={onClick}>{label}</Button>
        ))}
      </footer>
    </ModalShell>
  );
}

const stop = (e) => e.stopPropagation();

export default function ActivityPanel({ status, stats = {}, onStatusChange, onChanged }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 200);
  const [openRow, setOpenRow] = useState(null);
  /** What the delete dialog is about: { group } to clear a status, { row } for one email. */
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');
  /** The hold being changed: { kind: 'cancel' | 'send', email }. */
  const [hold, setHold] = useState(null);
  const [correcting, setCorrecting] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (status) params.set('status', status);
      const res = await api(`/email-center/deliveries?${params}`);
      setRows(res.data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  // An email on hold leaves by itself: show it as sent without a manual refresh.
  const holding = rows.some((row) => isHeld(row));
  useEffect(() => {
    if (!holding) return undefined;
    const timer = setInterval(load, 30_000);
    return () => clearInterval(timer);
  }, [holding, load]);

  const actionsFor = (row) => {
    if (!row) return [];
    const open = (fn) => () => { setOpenRow(null); setMessage(''); fn(); };
    if (isHeld(row)) {
      return [
        { label: 'Cancel sending', icon: X, danger: true, onClick: open(() => setHold({ kind: 'cancel', email: row })) },
        { label: 'Send now', icon: SendHorizontal, onClick: open(() => setHold({ kind: 'send', email: row })) },
      ];
    }
    return canCorrect(row) ? [{ label: 'Sent by mistake', icon: Undo2, onClick: open(() => setCorrecting(row._id)) }] : [];
  };
  const finished = (text) => {
    setMessage(text);
    load();
    onChanged?.();
  };

  const visible = useMemo(() => filterDeliveries(rows, debounced), [rows, debounced]);
  const counts = { queued: stats.queued, failed: stats.failed };

  const confirmDelete = async (deletionReason) => {
    const { group, row } = target;
    const body = deletionReasonBody(deletionReason);
    setDeleting(true);
    setMessage('');
    let failure = '';
    try {
      if (group) {
        const { data } = await api('/email-center/deliveries/clear', {
          method: 'POST',
          body: { ...body, status: group.status },
        });
        const left = data.remaining ? ` ${emailCount(data.remaining)} left, being sent or just added.` : '';
        setMessage(`${emailCount(data.deleted, group.noun)} cleared.${left}`);
      } else {
        await api(`/email-center/deliveries/${row._id}`, { method: 'DELETE', body });
        setMessage(`Deleted “${deliveryTitle(row)}”.`);
      }
    } catch (e) {
      failure = e.message;
    }
    setTarget(null);
    setDeleting(false);
    await Promise.all([load(), onChanged?.()]);
    if (failure) setError(failure);
  };

  const dialogCopy = target?.group
    ? {
        title: `Clear ${emailCount(stats[target.group.status] || 0, target.group.noun)}?`,
        message: target.group.warning,
        confirmLabel: target.group.label,
      }
    : {
        title: `Delete “${deliveryTitle(target?.row)}”?`,
        message: deleteWarning(target?.row),
        confirmLabel: 'Delete email',
      };

  return (
    <div className="ecx-stack">
      <div className="ecx-toolbar">
        <div className="ecx-pills" role="tablist" aria-label="Filter by status">
          {DELIVERY_STATUSES.map((opt) => {
            const active = status === opt.value;
            const count = counts[opt.value];
            return (
              <button
                key={opt.value || 'all'}
                type="button"
                role="tab"
                aria-selected={active}
                className={`ecx-pill${active ? ' is-active' : ''}${opt.value === 'failed' && count ? ' is-alert' : ''}`}
                onClick={() => onStatusChange(opt.value)}
              >
                {opt.label}
                {count ? ' ' : null}
                {count ? <span className="ecx-pill__count">{count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="ecx-toolbar__right">
          <input
            type="search"
            className="field-input ecx-search"
            placeholder="Search subject, recipient or error"
            aria-label="Search emails"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {clearableGroups(status).filter((group) => stats[group.status] > 0).map((group) => (
            <Button
              key={group.status}
              variant="secondary"
              onClick={() => setTarget({ group })}
            >
              {group.label}
            </Button>
          ))}
          <Button variant="secondary" loading={loading} onClick={load}>Refresh</Button>
        </div>
      </div>

      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
      {message ? <FeedbackBanner variant="success">{message}</FeedbackBanner> : null}

      <section className="card ecx-card ecx-card--flush">
        {!loading && !visible.length ? (
          <EmptyState
            variant="inline"
            title={query ? 'No emails match your search' : 'No emails here'}
            description={
              query
                ? 'Try a different word, or clear the search.'
                : status
                  ? `There are no ${deliveryStatusLabel(status).toLowerCase()} emails right now.`
                  : 'Emails appear here as soon as something is queued to send.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="ecx-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>To</th>
                  <th>Status</th>
                  <th>When</th>
                  <th className="ecx-cell-actions"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr
                    key={row._id}
                    className="ecx-row"
                    tabIndex={0}
                    onClick={() => setOpenRow(row)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setOpenRow(row);
                      }
                    }}
                  >
                    <td>
                      <strong className="ecx-ellipsis ecx-cell-title">{deliveryTitle(row)}</strong>
                      {row.lastError ? (
                        <span className="ecx-error-text ecx-ellipsis ecx-cell-sub" title={row.lastError}>{row.lastError}</span>
                      ) : (
                        <span className="muted ecx-cell-sub">{row.triggerCode ? `Rule: ${row.triggerCode}` : 'Sent directly'}</span>
                      )}
                    </td>
                    <td className="ecx-cell-to">{deliveryRecipients(row).join(', ') || 'None'}</td>
                    <td>
                      <StatusBadge row={row} />
                      {row.attempts > 1 ? <span className="muted ecx-cell-sub">{row.attempts} tries</span> : null}
                    </td>
                    <td className="muted ecx-nowrap">{isHeld(row) ? `Leaves at ${formatTime(row.heldUntil)}` : formatDateTime(row.sentAt || row.updatedAt || row.createdAt)}</td>
                    <td className="ecx-cell-actions" onClick={stop} onKeyDown={stop}>
                      <RowActions
                        menu
                        subject={deliveryTitle(row)}
                        items={[...actionsFor(row), { label: 'Delete', icon: Trash2, danger: true, onClick: () => setTarget({ row }) }]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length >= 100 ? <p className="muted ecx-footnote">Showing the latest 100 emails{status ? ` with this status` : ''}.</p> : null}
      </section>

      <DeliveryDetailDialog row={openRow} onClose={() => setOpenRow(null)} actions={actionsFor(openRow)} />
      <EmailHoldDialog kind={hold?.kind} email={hold?.email} onClose={() => setHold(null)} onDone={finished} />
      <EmailCorrectionDialog id={correcting} onClose={() => setCorrecting('')} onDone={(data) => finished(correctionMessage(data))} />
      <DeleteConfirmDialog
        open={Boolean(target)}
        {...dialogCopy}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setTarget(null)}
      />
    </div>
  );
}
