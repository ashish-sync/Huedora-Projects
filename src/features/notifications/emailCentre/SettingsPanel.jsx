import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { settingsError } from './tabs.js';

function Row({ title, hint, children }) {
  return (
    <div className="ecx-setting">
      <div className="ecx-setting__text">
        <strong>{title}</strong>
        {hint ? <span className="muted">{hint}</span> : null}
      </div>
      <div className="ecx-setting__control">{children}</div>
    </div>
  );
}

function SmtpFact({ label, value, ok }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={ok === false ? 'ecx-error-text' : ''}>{value}</dd>
    </div>
  );
}

export default function SettingsPanel({ overview, draft, saved, dirty, loading, saving, onChange, onSave, onDiscard }) {
  const smtp = overview?.settings?.smtp || {};
  const smtpOk = Boolean(overview?.stats?.transportConfigured || smtp.configured);
  const problem = settingsError(draft);
  const disabled = loading || saving;

  const set = (patch) => onChange({ ...draft, ...patch });
  const setDigest = (key, value) => onChange({ ...draft, digest: { ...draft.digest, [key]: value } });
  const setHosting = (key, value) => onChange({ ...draft, directAdmin: { ...draft.directAdmin, [key]: value } });

  return (
    <form
      className="ecx-stack ecx-settings"
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem && dirty) onSave();
      }}
    >
      <section className="card ecx-card" aria-labelledby="ecx-set-sending">
        <header className="ecx-card__head"><h3 id="ecx-set-sending">Sending</h3></header>
        <Row
          title="Send emails"
          hint={draft.enabled
            ? 'On: queued emails go out automatically.'
            : 'Off: emails are kept in the queue and nothing is sent.'}
        >
          <label className={`ecx-toggle ecx-toggle--labelled${draft.enabled ? ' is-on' : ''}`}>
            <input type="checkbox" checked={draft.enabled} disabled={disabled} onChange={(e) => set({ enabled: e.target.checked })} />
            <span className="ecx-toggle__track" aria-hidden="true"><span className="ecx-toggle__thumb" /></span>
            <span>{draft.enabled ? 'On' : 'Off'}</span>
          </label>
        </Row>
        <Row title="Daily send limit" hint="The most emails TYLO ONE will send in one day. Extra emails wait until tomorrow.">
          <Input
            label="Emails per day"
            type="number"
            min="1"
            step="1"
            value={draft.dailyQuota}
            disabled={disabled}
            onChange={(e) => set({ dailyQuota: e.target.value })}
            containerClassName="ecx-narrow"
          />
        </Row>
        <Row title="Summary emails" hint="Which summary (digest) emails may be sent. Rules choose which summary they use.">
          <div className="ecx-checks" role="group" aria-label="Summary emails">
            {[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(([key, label]) => (
              <label key={key} className="ecx-check-row">
                <input type="checkbox" checked={draft.digest[key]} disabled={disabled} onChange={(e) => setDigest(key, e.target.checked)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </Row>
      </section>

      <section className="card ecx-card" aria-labelledby="ecx-set-smtp">
        <header className="ecx-card__head">
          <h3 id="ecx-set-smtp">Mail server (SMTP)</h3>
          <span className={`badge tone-${smtpOk ? 'ok' : 'danger'}`}>{smtpOk ? 'Connected' : 'Not set up'}</span>
        </header>
        {!smtpOk ? (
          <FeedbackBanner variant="warning">
            These values come from the server environment (the EMAIL_SMTP_* and SMTP_PASS variables). Ask whoever manages the server to fill in the missing ones.
          </FeedbackBanner>
        ) : (
          <p className="muted">These values come from the server environment and can only be changed there.</p>
        )}
        <dl className="ecx-facts">
          <SmtpFact label="Server" value={smtp.host ? `${smtp.host}${smtp.port ? `:${smtp.port}` : ''}` : 'Missing'} ok={Boolean(smtp.host)} />
          <SmtpFact label="Secure connection" value={smtp.secure ? 'Yes' : 'No'} />
          <SmtpFact label="Sign-in user" value={smtp.user || 'Missing'} ok={Boolean(smtp.user)} />
          <SmtpFact label="Password" value={smtp.passwordConfigured ? 'Set' : 'Missing'} ok={Boolean(smtp.passwordConfigured)} />
          <SmtpFact label="Sent from" value={smtp.fromEmail ? `${smtp.fromName ? `${smtp.fromName} ` : ''}<${smtp.fromEmail}>` : 'Missing'} ok={Boolean(smtp.fromEmail)} />
          <SmtpFact label="Replies go to" value={smtp.replyTo || 'Same as sender'} />
        </dl>
      </section>

      <section className="card ecx-card" aria-labelledby="ecx-set-hosting">
        <header className="ecx-card__head"><h3 id="ecx-set-hosting">Hosting limits and notes</h3></header>
        <Row title="Hosting provider's daily limit" hint="Optional. If your email host caps sending, enter it here so the daily limit never goes above it. 0 means unknown.">
          <Input
            label="Provider limit per day"
            type="number"
            min="0"
            step="1"
            value={draft.directAdmin.dailyLimit}
            disabled={disabled}
            onChange={(e) => setHosting('dailyLimit', e.target.value)}
            containerClassName="ecx-narrow"
          />
        </Row>
        <Row title="Checked by" hint="Who confirmed the provider limit.">
          <Input label="Name" value={draft.directAdmin.checkedBy} disabled={disabled} onChange={(e) => setHosting('checkedBy', e.target.value)} placeholder="Admin name" />
        </Row>
        <label className="field">
          <span>Hosting notes</span>
          <textarea className="field-input" rows={2} value={draft.directAdmin.notes} disabled={disabled} onChange={(e) => setHosting('notes', e.target.value)} placeholder="Any provider limits or constraints" />
        </label>
        <label className="field">
          <span>Internal notes</span>
          <textarea className="field-input" rows={2} value={draft.adminNotes} disabled={disabled} onChange={(e) => set({ adminNotes: e.target.value })} placeholder="For example: keep email volume deliberately low" />
        </label>
      </section>

      <footer className={`ecx-savebar ecx-savebar--sticky${dirty ? ' is-dirty' : ''}`} aria-live="polite">
        <span className={problem && dirty ? 'ecx-error-text' : 'muted'}>
          {problem && dirty ? problem : dirty ? 'You have unsaved changes.' : 'All changes saved.'}
          {dirty && draft.enabled !== saved.enabled ? ` Sending will be turned ${draft.enabled ? 'on' : 'off'}.` : ''}
        </span>
        <div className="ecx-savebar__actions">
          <Button variant="secondary" disabled={!dirty || saving} onClick={onDiscard}>Discard</Button>
          <Button type="submit" loading={saving} disabled={!dirty || Boolean(problem)}>Save changes</Button>
        </div>
      </footer>
    </form>
  );
}
