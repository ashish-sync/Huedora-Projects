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
  onSettingsChange,
  onSaveSettings,
  saving,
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
  const smtpOk = Boolean(stats.transportConfigured || smtp.configured);
  const emailOn = settings.enabled === true;

  const setField = (patch) => onSettingsChange({ ...settings, ...patch });
  const setDigest = (key, value) =>
    onSettingsChange({ ...settings, digest: { ...settings.digest, [key]: value } });
  const setDirectAdmin = (key, value) =>
    onSettingsChange({
      ...settings,
      directAdmin: { ...settings.directAdmin, [key]: value },
    });

  return (
    <div className="ec-panel">
      <section
        className={`ec-hero card${emailOn && smtpOk ? ' ec-hero--ok' : emailOn ? ' ec-hero--warn' : ' ec-hero--off'}`}
        aria-label="Email status"
      >
        <div className="ec-hero__main">
          <p className="ec-hero__eyebrow">Outbound email</p>
          <h2 className="ec-hero__title">
            {!smtpOk
              ? 'SMTP is not ready'
              : emailOn
                ? 'Email is sending'
                : 'Email is paused'}
          </h2>
          <p className="ec-hero__lede muted">
            {!smtpOk
              ? 'Set up SMTP in the environment first, then turn processing on.'
              : emailOn
                ? 'Queued messages go out on their own, within your daily limit.'
                : 'Turn processing on when you are ready. New mail can still be queued while this is off.'}
          </p>
          <div className="ec-hero__pills" aria-label="Health">
            <span className={`badge tone-${smtpOk ? 'ok' : 'danger'}`}>
              SMTP {smtpOk ? 'ready' : 'missing'}
            </span>
            <span className={`badge tone-${stats.pumpActive ? 'ok' : 'neutral'}`}>
              Pump {stats.pumpActive ? 'active' : 'idle'}
            </span>
            <span className={`badge tone-${stats.queueDraining ? 'warn' : 'neutral'}`}>
              Queue {stats.queueDraining ? 'draining' : 'idle'}
            </span>
          </div>
        </div>
        <form
          className="ec-hero__controls"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveSettings();
          }}
        >
          <label className="ec-switch">
            <input
              type="checkbox"
              checked={emailOn}
              disabled={loading || saving}
              onChange={(e) => setField({ enabled: e.target.checked })}
            />
            <span className="ec-switch__ui" aria-hidden="true" />
            <span className="ec-switch__label">
              {emailOn ? 'Processing on' : 'Processing off'}
            </span>
          </label>
          <Input
            label="Daily send limit"
            type="number"
            min="1"
            value={settings.dailyQuota}
            onChange={(e) => setField({ dailyQuota: e.target.value })}
            disabled={loading || saving}
          />
          <div className="ec-digest-row" role="group" aria-label="Digest cadence">
            <label className="ec-check ec-check--compact">
              <input
                type="checkbox"
                checked={settings.digest.daily}
                onChange={(e) => setDigest('daily', e.target.checked)}
                disabled={loading || saving}
              />
              <span>Daily digests</span>
            </label>
            <label className="ec-check ec-check--compact">
              <input
                type="checkbox"
                checked={settings.digest.weekly}
                onChange={(e) => setDigest('weekly', e.target.checked)}
                disabled={loading || saving}
              />
              <span>Weekly</span>
            </label>
            <label className="ec-check ec-check--compact">
              <input
                type="checkbox"
                checked={settings.digest.monthly}
                onChange={(e) => setDigest('monthly', e.target.checked)}
                disabled={loading || saving}
              />
              <span>Monthly</span>
            </label>
          </div>
          <Button type="submit" loading={saving} disabled={loading}>
            Save
          </Button>
        </form>
      </section>

      <div className="ec-stats" aria-label="Today at a glance">
        <div className="ec-stat">
          <strong>{stats.queued ?? 0}</strong>
          <span>Waiting to send</span>
        </div>
        <div className="ec-stat">
          <strong>{stats.sentToday ?? 0}</strong>
          <span>Sent today</span>
        </div>
        <div className="ec-stat">
          <strong>{stats.failed ?? 0}</strong>
          <span>Failed</span>
        </div>
        <div className="ec-stat">
          <strong>{settings.dailyQuota}</strong>
          <span>Daily limit</span>
        </div>
      </div>

      <div className="ec-grid ec-grid--two">
        <section className="card ec-card">
          <header className="ec-card__header">
            <div>
              <h2>Send a test</h2>
              <p className="muted ec-card__lede">Quick check that SMTP can deliver a message.</p>
            </div>
          </header>
          <div className="ec-inline">
            <Input
              label="Recipient"
              value={testEmail}
              onChange={(e) => onTestEmailChange(e.target.value)}
              placeholder="you@company.com"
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
            <div>
              <h2>Clear the queue</h2>
              <p className="muted ec-card__lede">
                This usually runs by itself. Use it only if mail looks stuck.
              </p>
            </div>
          </header>
          <Button variant="secondary" loading={processing} onClick={onRequestProcessQueue}>
            Process queue now
          </Button>
        </section>
      </div>

      <section className="card ec-card">
        <header className="ec-card__header">
          <div>
            <h2>Recent problems</h2>
            <p className="muted ec-card__lede">Recent failed sends. Start here if something looks wrong.</p>
          </div>
        </header>
        {failures.length ? (
          <div className="table-wrap">
            <table className="ec-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>To</th>
                  <th>Status</th>
                  <th>When</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {failures.map((row) => (
                  <tr key={row._id}>
                    <td>{row.subject || row.templateCode || row.triggerCode || 'Email'}</td>
                    <td>{Array.isArray(row.to) ? row.to.join(', ') : row.to || 'None'}</td>
                    <td>
                      <span className={`badge tone-${deliveryStatusTone(row.status)}`}>
                        {row.status || 'Unknown'}
                      </span>
                    </td>
                    <td className="muted">{formatDateTime(row.updatedAt || row.createdAt)}</td>
                    <td className="muted">{row.lastError || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{loading ? 'Loading…' : 'No recent failures. Looking good.'}</p>
        )}
      </section>

      <details className="ec-advanced card">
        <summary className="ec-advanced__summary">SMTP and hosting details</summary>
        <div className="ec-advanced__body">
          <dl className="ec-kv">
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
              <dd>{smtp.passwordConfigured ? 'Set in environment' : 'Missing'}</dd>
            </div>
          </dl>

          <div className="ec-grid ec-grid--two ec-advanced__fields">
            <Input
              label="Hosting daily limit (optional)"
              type="number"
              min="0"
              value={settings.directAdmin.dailyLimit}
              onChange={(e) => setDirectAdmin('dailyLimit', e.target.value)}
            />
            <Input
              label="Verified by"
              value={settings.directAdmin.checkedBy}
              onChange={(e) => setDirectAdmin('checkedBy', e.target.value)}
              placeholder="Admin name"
            />
          </div>
          <label className="field">
            <span>Hosting notes</span>
            <textarea
              className="field-input"
              rows={2}
              value={settings.directAdmin.notes}
              onChange={(e) => setDirectAdmin('notes', e.target.value)}
              placeholder="Any provider limits or constraints"
            />
          </label>
          <label className="field">
            <span>Internal notes</span>
            <textarea
              className="field-input"
              rows={2}
              value={settings.adminNotes}
              onChange={(e) => setField({ adminNotes: e.target.value })}
              placeholder="Keep email volume deliberately low"
            />
          </label>
          <div className="ec-actions">
            <Button type="button" loading={saving} onClick={onSaveSettings}>
              Save details
            </Button>
          </div>
        </div>
      </details>
    </div>
  );
}
