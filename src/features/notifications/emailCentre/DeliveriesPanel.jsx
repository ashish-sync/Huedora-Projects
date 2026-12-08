import AdaptiveSelect from '../../../components/ui/AdaptiveSelect.jsx';
import Button from '../../../components/ui/Button.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { deliveryStatusTone } from './tabs.js';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'queued', label: 'Queued' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
  { value: 'deferred', label: 'Deferred' },
];

export default function DeliveriesPanel({
  rows = [],
  status,
  onStatusChange,
  onRefresh,
  loading,
}) {
  return (
    <section className="card ec-card">
      <header className="ec-card__header">
        <h2>Delivery log</h2>
        <div className="ec-inline ec-inline--end">
          <AdaptiveSelect
            aria-label="Filter by status"
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </AdaptiveSelect>
          <Button variant="secondary" size="compact" loading={loading} onClick={onRefresh}>
            Refresh
          </Button>
        </div>
      </header>

      {!loading && !rows.length ? (
        <EmptyState
          variant="inline"
          title="No deliveries"
          description={
            status
              ? 'No rows match this status filter.'
              : 'Outbound email activity will appear here once the queue runs.'
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="ec-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>To</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Created</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <strong>{row.subject || row.templateCode || row.triggerCode || 'Email'}</strong>
                    {row.templateCode ? (
                      <div className="muted mono-sm">{row.templateCode}</div>
                    ) : null}
                  </td>
                  <td>{Array.isArray(row.to) ? row.to.join(', ') : row.to || '—'}</td>
                  <td>
                    <span className={`badge tone-${deliveryStatusTone(row.status)}`}>
                      {row.status || '—'}
                    </span>
                  </td>
                  <td>{row.attempts || 0}</td>
                  <td className="muted">{formatDateTime(row.createdAt)}</td>
                  <td className="muted">{row.lastError || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
