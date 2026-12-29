import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { deliveryRecipients, deliveryTitle, ruleDeliveryLabel } from './tabs.js';

function StatTile({ value, label, hint, tone = 'neutral', onClick }) {
  return (
    <button
      type="button"
      className={`ecx-stat tone-${tone}`}
      onClick={onClick}
      aria-label={`${value} ${label}${hint ? `. ${hint}` : ''}`}
    >
      <strong>{value}</strong>
      <span className="ecx-stat__label">{label}</span>
      {hint ? <span className="ecx-stat__hint">{hint}</span> : null}
    </button>
  );
}

export default function OverviewPanel({
  overview,
  settings,
  health,
  loading,
  busy,
  onHealthAction,
  onOpenActivity,
  onOpenTab,
  onPause,
  onProcessQueue,
  onSendTest,
  defaultTestEmail,
}) {
  const stats = overview?.stats || {};
  const failures = overview?.recentFailures || [];
  const triggers = overview?.triggers || [];
  const emailRules = triggers.filter((t) => t.emailEnabled);
  const [testTo, setTestTo] = useState('');
  useEffect(() => {
    setTestTo((prev) => prev || defaultTestEmail || '');
  }, [defaultTestEmail]);

  const quota = Number(settings.dailyQuota) || 0;
  const usedPct = quota ? Math.min(100, Math.round(((stats.sentToday || 0) / quota) * 100)) : 0;
  const smtpReady = health.action !== 'settings';
  const testValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testTo.trim());

  return (
    <div className="ecx-stack">
      <section className={`ecx-health tone-${health.tone}`} aria-label="Email status">
        <div className="ecx-health__text">
          <h2>{health.title}</h2>
          {health.detail ? <p>{health.detail}</p> : null}
        </div>
        <div className="ecx-health__actions">
          {health.action ? (
            <Button onClick={onHealthAction} loading={busy === 'sending'}>{health.actionLabel}</Button>
          ) : null}
          {settings.enabled && smtpReady ? (
            <Button variant="secondary" onClick={onPause} loading={busy === 'sending'}>Pause sending</Button>
          ) : null}
        </div>
      </section>

      <div className="ecx-stats" aria-label="Today at a glance">
        <StatTile
          value={stats.queued ?? 0}
          label="Waiting to send"
          hint={!settings.enabled && stats.queued ? 'Kept while paused' : stats.held ? `${stats.held} on hold, can be cancelled` : 'Goes out automatically'}
          tone={stats.queued && !settings.enabled ? 'warn' : 'neutral'}
          onClick={() => onOpenActivity('queued')}
        />
        <StatTile
          value={stats.sentToday ?? 0}
          label="Sent today"
          hint={quota ? `${usedPct}% of the ${quota}/day limit` : ''}
          tone={usedPct >= 90 ? 'warn' : 'ok'}
          onClick={() => onOpenActivity('sent')}
        />
        <StatTile
          value={stats.failed ?? 0}
          label="Failed"
          hint={stats.failed ? 'Needs a look' : 'None'}
          tone={stats.failed ? 'danger' : 'neutral'}
          onClick={() => onOpenActivity('failed')}
        />
        <StatTile
          value={`${emailRules.length}/${triggers.length}`}
          label="Rules that email"
          hint="Manage notification rules"
          onClick={() => onOpenTab('rules')}
        />
      </div>

      <div className="ecx-columns">
        <section className="card ecx-card" aria-labelledby="ecx-attention">
          <header className="ecx-card__head">
            <h3 id="ecx-attention">Recent failures</h3>
            {failures.length ? (
              <button type="button" className="ecx-link" onClick={() => onOpenActivity('failed')}>View all</button>
            ) : null}
          </header>
          {failures.length ? (
            <ul className="ecx-list">
              {failures.slice(0, 5).map((row) => (
                <li key={row._id} className="ecx-list__item">
                  <div className="ecx-list__main">
                    <strong className="ecx-ellipsis">{deliveryTitle(row)}</strong>
                    <span className="muted ecx-ellipsis">To {deliveryRecipients(row).join(', ') || 'no recipient'}</span>
                    <span className="ecx-error-text ecx-ellipsis" title={row.lastError}>{row.lastError || 'No error message'}</span>
                  </div>
                  <span className="muted ecx-nowrap">{formatDateTime(row.updatedAt || row.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted ecx-empty">{loading ? 'Loading…' : 'No failed emails. Everything sent so far was delivered to the mail server.'}</p>
          )}
        </section>

        <section className="card ecx-card" aria-labelledby="ecx-rules-summary">
          <header className="ecx-card__head">
            <h3 id="ecx-rules-summary">What gets emailed</h3>
            <button type="button" className="ecx-link" onClick={() => onOpenTab('rules')}>Change</button>
          </header>
          {emailRules.length ? (
            <ul className="ecx-list">
              {emailRules.map((t) => (
                <li key={t.code} className="ecx-list__item">
                  <span className="ecx-ellipsis">{t.name}</span>
                  <span className="muted ecx-nowrap">{ruleDeliveryLabel(t)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted ecx-empty">{loading ? 'Loading…' : 'No rule sends email right now. People only get in-app alerts.'}</p>
          )}
        </section>
      </div>

      <section className="card ecx-card" aria-labelledby="ecx-tools">
        <header className="ecx-card__head">
          <h3 id="ecx-tools">Tools</h3>
        </header>
        <div className="ecx-tools">
          <form
            className="ecx-tool"
            onSubmit={(e) => {
              e.preventDefault();
              if (testValid && smtpReady) onSendTest(testTo.trim());
            }}
          >
            <div className="ecx-tool__text">
              <strong>Send a test email</strong>
              <span className="muted">Checks that the mail server accepts and delivers a message.</span>
            </div>
            <div className="ecx-inline">
              <Input
                label="Send to"
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@company.com"
                containerClassName="ecx-grow"
              />
              <Button type="submit" variant="secondary" loading={busy === 'test'} disabled={!testValid || !smtpReady}>
                Send test
              </Button>
            </div>
          </form>
          <div className="ecx-tool">
            <div className="ecx-tool__text">
              <strong>Send waiting emails now</strong>
              <span className="muted">
                {!smtpReady
                  ? 'Available once the mail server is set up.'
                  : !settings.enabled
                    ? 'Turn sending on first. Nothing is sent while paused.'
                    : stats.queueDraining
                      ? 'The queue is being sent right now.'
                      : !stats.queued
                        ? 'Nothing is waiting right now.'
                        : 'Normally automatic. Use only if emails look stuck.'}
              </span>
            </div>
            <Button
              variant="secondary"
              loading={busy === 'queue'}
              disabled={!stats.queued || !settings.enabled || !smtpReady}
              onClick={onProcessQueue}
            >
              Send now{stats.queued ? ` (${stats.queued})` : ''}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
