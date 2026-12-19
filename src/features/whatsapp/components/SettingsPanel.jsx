import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import { statusMeta } from '../whatsappUtils.js';
import { Check as CheckIcon, X } from 'lucide-react';

function Check({ ok, label }) {
  return (
    <li className={`wa-check-row ${ok ? 'is-ok' : 'is-missing'}`}>
      {ok ? <CheckIcon size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />} {label}
    </li>
  );
}

/** Health, kill switch and privacy settings. Secrets are never shown — only “configured”. */
export default function SettingsPanel({ overview, canManage, saving, onSave, onResume }) {
  const settings = overview?.settings || {};
  const config = overview?.config || {};
  const dispatcher = overview?.dispatcher || {};
  const counts = overview?.counts || {};
  const [retention, setRetention] = useState(settings.retentionDays || 180);
  const [optOut, setOptOut] = useState((settings.optOutKeywords || []).join(', '));
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    setRetention(settings.retentionDays || 180);
    setOptOut((settings.optOutKeywords || []).join(', '));
  }, [settings.retentionDays, settings.optOutKeywords]);

  const keywords = optOut.split(',').map((k) => k.trim()).filter(Boolean);
  const retentionOk = Number.isInteger(Number(retention)) && Number(retention) >= 30 && Number(retention) <= 3650;

  return (
    <section className="wa-panel wa-settings" aria-label="Settings">
      <div className="wa-card">
        <h3>Sending</h3>
        <p>
          WhatsApp sending is <strong>{settings.enabled ? 'ON' : 'OFF'}</strong>.
          {' '}When off, every new message is blocked and recorded; nothing reaches Meta.
        </p>
        {canManage && (
          <Button
            variant={settings.enabled ? 'danger' : 'primary'}
            onClick={() => setConfirm(settings.enabled ? 'off' : 'on')}
            loading={saving}
          >
            {settings.enabled ? 'Switch sending off' : 'Switch sending on'}
          </Button>
        )}
        {dispatcher.paused && (
          <div className="wa-alert">
            <p><strong>Dispatch paused:</strong> {dispatcher.pauseReason}</p>
            {canManage && <Button size="compact" variant="secondary" onClick={onResume}>Resume now</Button>}
          </div>
        )}
      </div>

      <div className="wa-card">
        <h3>Meta connection</h3>
        <ul className="wa-checks">
          <Check ok={config.provider === 'meta'} label={config.provider === 'meta' ? 'Live Meta Cloud API' : 'Test mode (mock provider — nothing is delivered)'} />
          <Check ok={config.accessTokenConfigured} label="Access token" />
          <Check ok={Boolean(config.phoneNumberId)} label={`Phone number ID ${config.phoneNumberId || ''}`} />
          <Check ok={config.wabaConfigured} label="WhatsApp Business Account ID (template sync)" />
          <Check ok={config.appSecretConfigured} label="App secret (webhook signatures)" />
          <Check ok={config.verifyTokenConfigured} label="Webhook verify token" />
          <Check ok={config.piiPepperConfigured} label="Privacy hashing key" />
        </ul>
        <p className="wa-muted">Webhook URL: <code>{config.webhookPath}</code> · Graph API {config.graphVersion}</p>
      </div>

      <div className="wa-card">
        <h3>Delivery health</h3>
        <dl className="wa-stats">
          {Object.entries(counts.outbound || {}).filter(([, n]) => n > 0).map(([s, n]) => (
            <div key={s}><dt>{statusMeta(s).label}</dt><dd>{n}</dd></div>
          ))}
          <div><dt>Conversations</dt><dd>{counts.conversations ?? 0}</dd></div>
          <div><dt>Webhook events failed</dt><dd>{(counts.webhooks?.failed || 0) + (counts.webhooks?.dead || 0)}</dd></div>
        </dl>
        {dispatcher.lastError && <p className="wa-muted">Last dispatch error: {dispatcher.lastError}</p>}
      </div>

      <div className="wa-card">
        <h3>Privacy (DPDP)</h3>
        <label className="wa-field">
          <span>Keep message text for (days)</span>
          <input type="number" min={30} max={3650} value={retention} disabled={!canManage} onChange={(e) => setRetention(e.target.value)} />
          {!retentionOk && <small className="wa-error">Between 30 and 3650 days</small>}
        </label>
        <label className="wa-field">
          <span>Opt-out keywords (comma separated)</span>
          <input value={optOut} disabled={!canManage} onChange={(e) => setOptOut(e.target.value)} />
          <small className="wa-muted">A customer who sends one of these is opted out of all business-initiated messages.</small>
        </label>
        {canManage && (
          <Button
            variant="secondary"
            disabled={!retentionOk || !keywords.length}
            loading={saving}
            onClick={() => onSave({ retentionDays: Number(retention), optOutKeywords: keywords })}
          >
            Save privacy settings
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm === 'on' ? 'Switch WhatsApp sending on?' : 'Switch WhatsApp sending off?'}
        message={confirm === 'on'
          ? 'Messages queued from now on will be sent to Meta and may be charged.'
          : 'All new messages will be blocked until sending is switched on again.'}
        confirmLabel={confirm === 'on' ? 'Switch on' : 'Switch off'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const next = confirm === 'on';
          setConfirm(null);
          await onSave({ enabled: next });
        }}
      />
    </section>
  );
}
