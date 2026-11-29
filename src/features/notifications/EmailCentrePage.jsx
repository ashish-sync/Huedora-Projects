import { useCallback, useEffect, useState } from 'react';
import PageShell from '../../components/ui/PageShell.jsx';
import { api } from '../../shared/api.js';
import './emailCentre.css';

function EmptyValue({ children }) {
  return <span className="muted">{children || 'Not set'}</span>;
}

export default function EmailCentrePage() {
  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState({
    enabled: false,
    dailyQuota: 100,
    digest: { daily: true, weekly: true, monthly: true },
    adminNotes: '',
    directAdmin: { dailyLimit: 0, checkedAt: '', checkedBy: '', notes: '' },
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api('/email-center/overview');
      const data = res.data || {};
      setOverview(data);
      setSettings({
        enabled: data.settings?.enabled === true,
        dailyQuota: Number(data.settings?.dailyQuota || 100) || 100,
        digest: {
          daily: data.settings?.digest?.daily !== false,
          weekly: data.settings?.digest?.weekly !== false,
          monthly: data.settings?.digest?.monthly !== false,
        },
        adminNotes: data.settings?.adminNotes || '',
        directAdmin: {
          dailyLimit: Number(data.settings?.directAdmin?.dailyLimit || 0) || 0,
          checkedAt: data.settings?.directAdmin?.checkedAt || '',
          checkedBy: data.settings?.directAdmin?.checkedBy || '',
          notes: data.settings?.directAdmin?.notes || '',
        },
      });
      if (!testEmail) {
        setTestEmail(data.settings?.smtp?.user || data.settings?.smtp?.fromEmail || '');
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [testEmail]);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/email-center/settings', { method: 'PUT', body: settings });
      setMessage('Email Centre settings saved.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleTrigger = async (trigger, patch) => {
    setError('');
    setMessage('');
    try {
      await api(`/email-center/triggers/${trigger.code}`, {
        method: 'PATCH',
        body: { ...trigger, ...patch },
      });
      setMessage(`Trigger updated: ${trigger.name}`);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const processQueue = async () => {
    setProcessing(true);
    setError('');
    setMessage('');
    try {
      const res = await api('/email-center/process-queue', { method: 'POST', body: {} });
      const data = res.data || {};
      setMessage(`Queue processed: sent ${data.sent || 0}, failed ${data.failed || 0}, deferred ${data.deferred || 0}.`);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setProcessing(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setError('');
    setMessage('');
    try {
      await api('/email-center/test', { method: 'POST', body: { to: testEmail } });
      setMessage(`Test email sent to ${testEmail}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <PageShell
      title="Email Centre"
      description="Central TYLO Care email controls. Immediate email should stay limited to critical action-required events."
      actions={(
        <button className="btn secondary" type="button" onClick={load} disabled={loading}>
          Refresh
        </button>
      )}
    >
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="success">{message}</p> : null}

      <div className="email-centre-grid">
        <section className="card email-centre-card">
          <div className="email-centre-card__header">
            <h2>SMTP Status</h2>
          </div>
          <dl className="email-centre-kv">
            <div><dt>Configured</dt><dd>{overview?.settings?.smtp?.configured ? 'Yes' : 'No'}</dd></div>
            <div><dt>Host</dt><dd>{overview?.settings?.smtp?.host || <EmptyValue />}</dd></div>
            <div><dt>Port</dt><dd>{overview?.settings?.smtp?.port || <EmptyValue />}</dd></div>
            <div><dt>Secure</dt><dd>{overview?.settings?.smtp?.secure ? 'Yes' : 'No'}</dd></div>
            <div><dt>User</dt><dd>{overview?.settings?.smtp?.user || <EmptyValue />}</dd></div>
            <div><dt>From</dt><dd>{overview?.settings?.smtp?.fromName} &lt;{overview?.settings?.smtp?.fromEmail}&gt;</dd></div>
            <div><dt>Reply-To</dt><dd>{overview?.settings?.smtp?.replyTo || <EmptyValue />}</dd></div>
            <div><dt>Password</dt><dd>{overview?.settings?.smtp?.passwordConfigured ? 'Configured in env' : 'Missing'}</dd></div>
          </dl>
          <div className="email-centre-inline">
            <input
              className="field-input"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Send test email to"
              aria-label="Test email address"
            />
            <button className="btn secondary" type="button" onClick={sendTest} disabled={testing || !testEmail.trim()}>
              {testing ? 'Sending…' : 'Send Test'}
            </button>
          </div>
        </section>

        <section className="card email-centre-card">
          <div className="email-centre-card__header">
            <h2>Queue & Limits</h2>
          </div>
          <div className="email-centre-stats">
            <div><strong>{overview?.stats?.queued ?? 0}</strong><span>Queued</span></div>
            <div><strong>{overview?.stats?.failed ?? 0}</strong><span>Failed</span></div>
            <div><strong>{overview?.stats?.sentToday ?? 0}</strong><span>Sent today</span></div>
            <div><strong>{settings.dailyQuota}</strong><span>Daily quota</span></div>
          </div>
          <button className="btn secondary" type="button" onClick={processQueue} disabled={processing}>
            {processing ? 'Processing…' : 'Process Queue'}
          </button>
        </section>
      </div>

      <section className="card email-centre-card">
        <div className="email-centre-card__header">
          <h2>Policy & Capacity</h2>
        </div>
        <form className="email-centre-form" onSubmit={saveSettings}>
          <label className="email-centre-check">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => setSettings((prev) => ({ ...prev, enabled: e.target.checked }))}
            />
            <span>Enable outbound email processing</span>
          </label>

          <label className="field">
            <span>Daily sending quota</span>
            <input
              className="field-input"
              type="number"
              min="1"
              value={settings.dailyQuota}
              onChange={(e) => setSettings((prev) => ({ ...prev, dailyQuota: e.target.value }))}
            />
          </label>

          <div className="email-centre-grid email-centre-grid--three">
            <label className="email-centre-check">
              <input type="checkbox" checked={settings.digest.daily} onChange={(e) => setSettings((prev) => ({ ...prev, digest: { ...prev.digest, daily: e.target.checked } }))} />
              <span>Daily digests enabled</span>
            </label>
            <label className="email-centre-check">
              <input type="checkbox" checked={settings.digest.weekly} onChange={(e) => setSettings((prev) => ({ ...prev, digest: { ...prev.digest, weekly: e.target.checked } }))} />
              <span>Weekly digests enabled</span>
            </label>
            <label className="email-centre-check">
              <input type="checkbox" checked={settings.digest.monthly} onChange={(e) => setSettings((prev) => ({ ...prev, digest: { ...prev.digest, monthly: e.target.checked } }))} />
              <span>Monthly digests enabled</span>
            </label>
          </div>

          <div className="email-centre-grid email-centre-grid--two">
            <label>
              <span>DirectAdmin daily limit</span>
              <input className="field-input" type="number" min="0" value={settings.directAdmin.dailyLimit} onChange={(e) => setSettings((prev) => ({ ...prev, directAdmin: { ...prev.directAdmin, dailyLimit: e.target.value } }))} />
            </label>
            <label>
              <span>Checked by</span>
              <input className="field-input" value={settings.directAdmin.checkedBy} onChange={(e) => setSettings((prev) => ({ ...prev, directAdmin: { ...prev.directAdmin, checkedBy: e.target.value } }))} placeholder="Administrator name" />
            </label>
          </div>

          <label>
            <span>DirectAdmin capacity notes</span>
            <textarea className="field-input" rows="3" value={settings.directAdmin.notes} onChange={(e) => setSettings((prev) => ({ ...prev, directAdmin: { ...prev.directAdmin, notes: e.target.value } }))} placeholder="Record the verified sending limit and any hosting constraints here." />
          </label>

          <label>
            <span>Administrative notes</span>
            <textarea className="field-input" rows="4" value={settings.adminNotes} onChange={(e) => setSettings((prev) => ({ ...prev, adminNotes: e.target.value }))} placeholder="Keep email volume deliberately low. Use immediate email only for critical action-required events." />
          </label>

          <div className="email-centre-actions">
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      </section>

      <div className="email-centre-grid">
        <section className="card email-centre-card">
          <div className="email-centre-card__header">
            <h2>Trigger Controls</h2>
          </div>
          <div className="email-centre-list">
            {(overview?.triggers || []).map((trigger) => (
              <article key={trigger.code} className="email-centre-row">
                <div>
                  <strong>{trigger.name}</strong>
                  <p>{trigger.description}</p>
                  <p className="muted">Level: {trigger.level} · Email mode: {trigger.emailMode} · Dedupe: {trigger.dedupeWindowMinutes} min</p>
                </div>
                <div className="email-centre-row__actions">
                  <label className="email-centre-check">
                    <input type="checkbox" checked={trigger.inAppEnabled !== false} onChange={(e) => toggleTrigger(trigger, { inAppEnabled: e.target.checked })} />
                    <span>In-app</span>
                  </label>
                  <label className="email-centre-check">
                    <input type="checkbox" checked={trigger.emailEnabled === true} onChange={(e) => toggleTrigger(trigger, { emailEnabled: e.target.checked })} />
                    <span>Email</span>
                  </label>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="card email-centre-card">
          <div className="email-centre-card__header">
            <h2>Templates</h2>
          </div>
          <div className="email-centre-list">
            {(overview?.templates || []).map((template) => (
              <article key={template.code} className="email-centre-row">
                <div>
                  <strong>{template.name}</strong>
                  <p>{template.description}</p>
                  <p className="muted">{template.code} · {template.category}</p>
                </div>
                <span className={`email-centre-pill${template.isActive ? ' is-active' : ''}`}>
                  {template.isActive ? 'Active' : 'Disabled'}
                </span>
              </article>
            ))}
          </div>
        </section>
      </div>

      <section className="card email-centre-card">
        <div className="email-centre-card__header">
          <h2>Delivery Log</h2>
        </div>
        <div className="email-centre-list">
          {(overview?.recentQueue || []).map((row) => (
            <article key={row._id} className="email-centre-row">
              <div>
                <strong>{row.subject || row.templateCode || row.triggerCode || 'Email'}</strong>
                <p>{Array.isArray(row.to) ? row.to.join(', ') : ''}</p>
                <p className="muted">Status: {row.status} · Attempts: {row.attempts || 0}{row.lastError ? ` · ${row.lastError}` : ''}</p>
              </div>
            </article>
          ))}
          {!loading && !(overview?.recentQueue || []).length ? <p className="muted">No email activity yet.</p> : null}
        </div>
      </section>
    </PageShell>
  );
}
