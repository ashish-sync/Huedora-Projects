import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { deliveryStatusTone } from './tabs.js';

function EmptyValue({ children }) {
  return <span className="muted">{children || 'Not set'}</span>;
}

export default function OverviewPanel({
  overview,
  settings,
  testEmail,
  onTestEmailChange,
  onRequestSendTest,
  onRequestProcessQueue,
  testing,
  processing,
  loading,
}) {
  const smtp = overview?.settings?.smtp || {};
  const stats = overview?.stats || {};
  const failures = overview?.recentFailures || [];

  return (
    <div className="ec-panel">
      <div className="ec-health-row" aria-label="Email health">
        <span className={`badge tone-${stats.transportConfigured || smtp.configured ? 'ok' : 'danger'}`}>
          SMTP {stats.transportConfigured || smtp.configured ? 'configured' : 'missing'}
        </span>
        <span className={`badge tone-${stats.pumpActive ? 'ok' : 'neutral'}`}>
          Pump {stats.pumpActive ? 'active' : 'idle'}
        </span>
        <span className={`badge tone-${stats.queueDraining ? 'warn' : 'neutral'}`}>
          Queue {stats.queueDraining ? 'draining' : 'idle'}
        </span>
        <span className={`badge tone-${settings.enabled ? 'ok' : 'warn'}`}>
          Processing {settings.enabled ? 'enabled' : 'paused'}
        </span>
      </div>

      <div className="ec-stats" aria-label="Queue statistics">
        <div className="ec-stat">
          <strong>{stats.queued ?? 0}</strong>
          <span>Queued</span>
        </div>
        <div className="ec-stat">
          <strong>{stats.failed ?? 0}</strong>
          <span>Failed</span>
        </div>
        <div className="ec-stat">
          <strong>{stats.sentToday ?? 0}</strong>
          <span>Sent today</span>
        </div>
        <div className="ec-stat">
          <strong>{settings.dailyQuota}</strong>
          <span>Daily quota</span>
        </div>
      </div>

      <div className="ec-grid ec-grid--two">
        <section className="card ec-card">
          <header className="ec-card__header">
            <h2>SMTP status</h2>
          </header>
          <dl className="ec-kv">
            <div>
              <dt>Configured</dt>
              <dd>{smtp.configured ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt>Host</dt>
              <dd>{smtp.host || <EmptyValue />}</dd>
            </div>
            <div>
              <dt>Port</dt>
              <dd>{smtp.port || <EmptyValue />}</dd>
            </div>
            <div>
              <dt>Secure</dt>
              <dd>{smtp.secure ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt>User</dt>
              <dd>{smtp.user || <EmptyValue />}</dd>
            </div>
            <div>
              <dt>From</dt>
              <dd>
                {smtp.fromName || smtp.fromEmail ? (
                  <>
                    {smtp.fromName} &lt;{smtp.fromEmail}&gt;
                  </>
                ) : (
                  <EmptyValue />
                )}
              </dd>
            </div>
            <div>
              <dt>Reply-To</dt>
              <dd>{smtp.replyTo || <EmptyValue />}</dd>
            </div>
            <div>
              <dt>Password</dt>
              <dd>{smtp.passwordConfigured ? 'Configured in env' : 'Missing'}</dd>
            </div>
          </dl>
          <div className="ec-inline">
            <Input
              label="Send test email to"
              value={testEmail}
              onChange={(e) => onTestEmailChange(e.target.value)}
              placeholder="recipient@example.com"
              disabled={loading}
            />
            <Button
              variant="secondary"
              loading={testing}
              disabled={!testEmail.trim()}
              onClick={onRequestSendTest}
            >
              Send test
            </Button>
          </div>
        </section>

        <section className="card ec-card">
          <header className="ec-card__header">
            <h2>Queue operations</h2>
          </header>
          <p className="muted ec-card__lede">
            Process pending outbound mail now. Use sparingly — the background pump also drains the
            queue when processing is enabled.
          </p>
          <Button variant="secondary" loading={processing} onClick={onRequestProcessQueue}>
            Process queue
          </Button>
        </section>
      </div>

      <section className="card ec-card">
        <header className="ec-card__header">
          <h2>Recent failures</h2>
        </header>
        {failures.length ? (
          <div className="table-wrap">
            <table className="ec-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>To</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {failures.map((row) => (
                  <tr key={row._id}>
                    <td>{row.subject || row.templateCode || row.triggerCode || 'Email'}</td>
                    <td>{Array.isArray(row.to) ? row.to.join(', ') : row.to || '—'}</td>
                    <td>
                      <span className={`badge tone-${deliveryStatusTone(row.status)}`}>
                        {row.status || '—'}
                      </span>
                    </td>
                    <td className="muted">{formatDateTime(row.updatedAt || row.createdAt)}</td>
                    <td className="muted">{row.lastError || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{loading ? 'Loading…' : 'No recent failures.'}</p>
        )}
      </section>
    </div>
  );
}
