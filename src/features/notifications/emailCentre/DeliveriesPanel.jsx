import Button from '../../../components/ui/Button.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { deliveryStatusTone } from './tabs.js';

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'queued', label: 'Waiting' },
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
    <div className="ec-panel">
      <header className="ec-section-intro ec-section-intro--row">
        <div>
          <h2 className="ec-section-intro__title">Activity</h2>
          <p className="muted ec-section-intro__lede">
            Recent outbound mail. Filter by status if something looks stuck.
          </p>
        </div>
        <Button variant="secondary" size="compact" loading={loading} onClick={onRefresh}>
          Refresh
        </Button>
      </header>

      <div className="ec-filter-pills" role="tablist" aria-label="Filter by status">
        {STATUS_OPTIONS.map((opt) => {
          const active = status === opt.value;
          return (
            <button
              key={opt.value || 'all'}
              type="button"
              role="tab"
              aria-selected={active}
              className={`ec-filter-pill${active ? ' is-active' : ''}`}
              onClick={() => onStatusChange(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <section className="card ec-card">
        {!loading && !rows.length ? (
          <EmptyState
            variant="inline"
            title="Nothing here yet"
            description={
              status
                ? 'Nothing matches this filter right now.'
                : 'Activity shows up here after the queue starts sending.'
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="ec-table">
              <thead>
                <tr>
                  <th>Message</th>
                  <th>To</th>
                  <th>Status</th>
                  <th>Tries</th>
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
                    <td>{Array.isArray(row.to) ? row.to.join(', ') : row.to || 'None'}</td>
                    <td>
                      <span className={`badge tone-${deliveryStatusTone(row.status)}`}>
                        {row.status || 'Unknown'}
                      </span>
                    </td>
                    <td>{row.attempts || 0}</td>
                    <td className="muted">{formatDateTime(row.createdAt)}</td>
                    <td className="muted">{row.lastError || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
