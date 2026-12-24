import { useEffect, useState } from 'react';
import { CircleCheck, CircleX } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';

function Check({ ok, label, hint }) {
  return (
    <li className={`wa-check-row ${ok ? 'is-ok' : 'is-missing'}`}>
      {ok ? <CircleCheck size={18} aria-hidden="true" /> : <CircleX size={18} aria-hidden="true" />}
      <span>{label}<span className="wa-sr">{ok ? ': yes' : ': no'}</span>{!ok && hint && <small>{hint}</small>}</span>
    </li>
  );
}

function Status({ on, title, children, action = null }) {
  return (
    <li className="wa-switch-row">
      <div>
        <strong>{title}</strong> <span className={`wa-pill ${on ? 'wa-pill--ok' : 'wa-pill--error'}`}>{on ? 'On' : 'Off'}</span>
        <p>{children}</p>
      </div>
      {action}
    </li>
  );
}

const SENT = ['accepted', 'sent', 'delivered', 'read'];

/** Switches, connection and privacy. Keys are never shown, only whether they are set. */
export default function SettingsPanel({ overview, canManage, saving, onSave, onResume }) {
  const settings = overview?.settings || {};
  const config = overview?.config || {};
  const features = overview?.features || {};
  const dispatcher = overview?.dispatcher || {};
  const counts = overview?.counts || {};
  const keywordText = (settings.optOutKeywords || []).join(', ');
  const [retention, setRetention] = useState(settings.retentionDays || 180);
  const [optOut, setOptOut] = useState(keywordText);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    setRetention(settings.retentionDays || 180);
    setOptOut(keywordText);
  }, [settings.retentionDays, keywordText]);

  const keywords = optOut.split(',').map((k) => k.trim()).filter(Boolean);
  const retentionOk = Number.isInteger(Number(retention)) && Number(retention) >= 30 && Number(retention) <= 3650;
  const changed = Number(retention) !== settings.retentionDays || keywords.join(', ') !== keywordText;
  const sum = (keys) => keys.reduce((n, k) => n + (counts.outbound?.[k] || 0), 0);
  const stats = [
    ['Sent', sum(SENT)],
    ['Delivered', sum(['delivered', 'read'])],
    ['Read', sum(['read'])],
    ['Waiting to send', sum(['queued', 'sending'])],
    ['Not delivered', sum(['failed', 'ambiguous'])],
    ['Refused by our rules', sum(['blocked'])],
  ];
  const webhookProblems = (counts.webhooks?.failed || 0) + (counts.webhooks?.dead || 0);

  if (!overview) return <p className="wa-muted" role="status">Loading…</p>;
  return (
    <section className="wa-settings" aria-label="Settings">
      <div className="wa-card">
        <h3>What is switched on</h3>
        <ul className="wa-switches">
          <Status
            on={settings.enabled}
            title="Sending"
            action={canManage && (
              <Button size="compact" variant={settings.enabled ? 'secondary' : 'primary'} onClick={() => setConfirm(settings.enabled ? 'off' : 'on')} loading={saving}>
                {settings.enabled ? 'Switch sending off' : 'Switch sending on'}
              </Button>
            )}
          >
            {settings.enabled ? 'Zen and your team can send messages.' : 'Nothing goes out. Zen and your team cannot answer anyone.'}
          </Status>
          <Status on={features.zen && settings.enabled} title="Zen's answers">
            {features.zen
              ? settings.enabled ? 'Zen answers clients about their own camps.' : 'Ready, but needs sending to be on.'
              : 'Every message goes to your team. Changed in the server settings.'}
          </Status>
          <Status
            on={settings.patientFormsAllowed}
            title="Patient Forms on WhatsApp"
            action={canManage && (
              <Button
                size="compact"
                variant="secondary"
                onClick={() => (settings.patientFormsAllowed ? onSave({ patientFormsAllowed: false }) : setConfirm('patients'))}
                loading={saving}
              >
                {settings.patientFormsAllowed ? 'Stop sending' : 'Allow'}
              </Button>
            )}
          >
            {settings.patientFormsAllowed
              ? 'Clients who ask Zen get the Patient Forms of their own camps.'
              : 'Zen sends clients selfies and Doctor Forms, but not Patient Forms.'}
          </Status>
          <Status on={features.campMessages && settings.enabled} title="Automatic camp messages">
            {features.campMessages
              ? 'Health Care Workers get camp details, reminders and changes.'
              : 'Health Care Workers get no automatic messages. Changed in the server settings.'}
          </Status>
        </ul>
        {dispatcher.paused && (
          <div className="wa-waiting" role="alert">
            <span><strong>Sending is paused.</strong> {dispatcher.pauseReason}</span>
            {canManage && <Button size="compact" variant="secondary" onClick={onResume}>Resume now</Button>}
          </div>
        )}
      </div>

      <div className="wa-card">
        <h3>Connection to Meta</h3>
        <ul className="wa-checks">
          <Check ok={config.provider === 'meta'} label="Connected to WhatsApp" hint="Test mode: nothing reaches real phones." />
          <Check ok={config.accessTokenConfigured} label="Access key" />
          <Check ok={Boolean(config.phoneNumberId)} label="Phone number" />
          <Check ok={config.wabaConfigured} label="WhatsApp account" hint="Needed to load templates." />
          <Check ok={config.appSecretConfigured && config.verifyTokenConfigured} label="Receiving messages" hint="Needs the app secret and verify token." />
          <Check ok={config.piiPepperConfigured} label="Number protection" hint="Needs the privacy key." />
          <Check ok={!webhookProblems} label="Received messages processed" hint={`${webhookProblems} could not be processed.`} />
          <Check ok={counts.approvedTemplates > 0} label={`${counts.approvedTemplates || 0} of ${counts.templates || 0} templates approved`} />
        </ul>
      </div>

      <div className="wa-card">
        <h3>Messages so far</h3>
        <dl className="wa-stats">{stats.map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
      </div>

      <div className="wa-card">
        <h3>Privacy</h3>
        <label className="wa-field">
          <span>Delete message text after (days)</span>
          <input type="number" min={30} max={3650} value={retention} disabled={!canManage} onChange={(e) => setRetention(e.target.value)} />
          {retentionOk
            ? <small className="wa-muted">Who, when and delivery status are kept. Deleted text cannot be brought back.</small>
            : <small className="wa-error">Enter 30 to 3650 days.</small>}
        </label>
        <label className="wa-field">
          <span>Words that stop updates</span>
          <input value={optOut} disabled={!canManage} onChange={(e) => setOptOut(e.target.value)} />
          <small className="wa-muted">Separate with commas. Someone who sends one of these gets no more updates until they send START.</small>
        </label>
        {canManage && (
          <Button
            variant="secondary"
            disabled={!changed || !retentionOk || !keywords.length}
            loading={saving}
            onClick={() => (Number(retention) < settings.retentionDays ? setConfirm('retention') : onSave({ retentionDays: Number(retention), optOutKeywords: keywords }))}
          >
            Save privacy settings
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={{ on: 'Switch WhatsApp sending on?', off: 'Switch WhatsApp sending off?', patients: 'Allow Patient Forms on WhatsApp?', retention: 'Delete older message text?' }[confirm]}
        message={{
          on: 'Zen and your team will be able to send messages. Meta may charge for some of them.',
          off: 'Zen stops answering and nobody can reply until sending is switched on again.',
          patients: 'Patient Forms have names and health details. Clients can ask Zen for the forms of their own camps, and forms already sent cannot be taken back. Allow this only if patients have agreed to it.',
          retention: `Text older than ${retention} days will be deleted within a day and cannot be brought back.`,
        }[confirm]}
        confirmLabel={{ on: 'Switch on', off: 'Switch off', patients: 'Allow Patient Forms', retention: 'Save and delete' }[confirm]}
        confirmVariant={confirm === 'on' ? 'primary' : 'danger'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const what = confirm;
          setConfirm(null);
          if (what === 'patients') await onSave({ patientFormsAllowed: true });
          else await onSave(what === 'retention' ? { retentionDays: Number(retention), optOutKeywords: keywords } : { enabled: what === 'on' });
        }}
      />
    </section>
  );
}
