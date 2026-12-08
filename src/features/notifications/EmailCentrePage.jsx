import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageShell from '../../components/ui/PageShell.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { MODULE } from '../../shared/labels.js';
import DeliveriesPanel from './emailCentre/DeliveriesPanel.jsx';
import OverviewPanel from './emailCentre/OverviewPanel.jsx';
import PolicyPanel from './emailCentre/PolicyPanel.jsx';
import TemplatesPanel from './emailCentre/TemplatesPanel.jsx';
import TriggersPanel from './emailCentre/TriggersPanel.jsx';
import {
  EMAIL_CENTRE_TABS,
  emptyEmailCentreSettings,
  parseEmailCentreTab,
  settingsFromOverview,
} from './emailCentre/tabs.js';
import './emailCentre.css';

export default function EmailCentrePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseEmailCentreTab(searchParams.get('tab'));

  const [overview, setOverview] = useState(null);
  const [settings, setSettings] = useState(() => emptyEmailCentreSettings());
  const [deliveries, setDeliveries] = useState([]);
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmAction, setConfirmAction] = useState(null);

  const selectTab = (tabId) => {
    const next = new URLSearchParams(searchParams);
    const id = parseEmailCentreTab(tabId);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    setSearchParams(next, { replace: true });
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api('/email-center/overview');
      const data = res.data || {};
      setOverview(data);
      setSettings(settingsFromOverview(data));
      setTestEmail((prev) =>
        prev ||
        data.settings?.smtp?.user ||
        data.settings?.smtp?.fromEmail ||
        ''
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDeliveries = useCallback(async (status = deliveryStatus) => {
    setDeliveriesLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (status) params.set('status', status);
      const res = await api(`/email-center/deliveries?${params}`);
      setDeliveries(res.data || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setDeliveriesLoading(false);
    }
  }, [deliveryStatus]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'deliveries') {
      loadDeliveries(deliveryStatus);
    }
  }, [activeTab, deliveryStatus, loadDeliveries]);

  const saveSettings = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/email-center/settings', { method: 'PUT', body: settings });
      setMessage('Email Centre settings saved.');
      await loadOverview();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const applyTriggerPatch = async (trigger, patch) => {
    setError('');
    setMessage('');
    try {
      await api(`/email-center/triggers/${trigger.code}`, {
        method: 'PATCH',
        body: { ...trigger, ...patch },
      });
      setMessage(`Trigger updated: ${trigger.name}`);
      await loadOverview();
    } catch (e) {
      setError(e.message);
    }
  };

  const saveTemplate = async (code, body) => {
    setSavingTemplate(true);
    setError('');
    setMessage('');
    try {
      await api(`/email-center/templates/${code}`, { method: 'PATCH', body });
      setMessage(`Template saved: ${body.name || code}`);
      await loadOverview();
    } catch (e) {
      setError(e.message);
    } finally {
      setSavingTemplate(false);
    }
  };

  const processQueue = async () => {
    setProcessing(true);
    setError('');
    setMessage('');
    try {
      const res = await api('/email-center/process-queue', { method: 'POST', body: {} });
      const data = res.data || {};
      setMessage(
        `Queue processed: sent ${data.sent || 0}, failed ${data.failed || 0}, deferred ${data.deferred || 0}.`
      );
      await loadOverview();
      if (activeTab === 'deliveries') await loadDeliveries();
    } catch (e) {
      setError(e.message);
    } finally {
      setProcessing(false);
      setConfirmAction(null);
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
      setConfirmAction(null);
    }
  };

  const processQueueRef = useRef(processQueue);
  processQueueRef.current = processQueue;
  const sendTestRef = useRef(sendTest);
  sendTestRef.current = sendTest;
  const applyTriggerPatchRef = useRef(applyTriggerPatch);
  applyTriggerPatchRef.current = applyTriggerPatch;

  let confirmTitle = 'Please confirm';
  let confirmMessage = '';
  let confirmLabel = 'Confirm';
  let confirmVariant = 'primary';
  let onConfirmAction = undefined;
  if (confirmAction?.type === 'process-queue') {
    confirmTitle = 'Process email queue?';
    confirmMessage = 'Send up to 50 queued messages now using the configured SMTP transport.';
    confirmLabel = processing ? 'Processing…' : 'Process queue';
    onConfirmAction = () => processQueueRef.current();
  } else if (confirmAction?.type === 'send-test') {
    confirmTitle = 'Send SMTP test?';
    confirmMessage = `Send a test message to ${testEmail.trim()}?`;
    confirmLabel = testing ? 'Sending…' : 'Send test';
    onConfirmAction = () => sendTestRef.current();
  } else if (confirmAction?.type === 'trigger') {
    const { trigger, patch } = confirmAction;
    const key = Object.keys(patch)[0];
    const turningOn = patch[key] === true;
    const channel = key === 'emailEnabled' ? 'email' : 'in-app';
    confirmTitle = `${turningOn ? 'Enable' : 'Disable'} ${channel}?`;
    confirmMessage = `Update “${trigger.name}” so ${channel} notifications are ${turningOn ? 'on' : 'off'}.`;
    confirmLabel = 'Update trigger';
    confirmVariant = turningOn ? 'primary' : 'danger';
    onConfirmAction = async () => {
      setConfirmAction(null);
      await applyTriggerPatchRef.current(trigger, patch);
    };
  }

  const tabs = (
    <div className="ec-tabs" role="tablist" aria-label="Email Centre sections">
      {EMAIL_CENTRE_TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          className={`ec-tab${activeTab === tab.id ? ' is-active' : ''}`}
          onClick={() => selectTab(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  return (
    <PageShell
      className="email-centre-page"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Email Centre' }]}
      title="Email Centre"
      description="Outbound TYLO Care email controls. Keep immediate email limited to critical action-required events."
      actions={(
        <Button variant="secondary" loading={loading} onClick={loadOverview}>
          Refresh
        </Button>
      )}
    >
      <FeedbackAlerts error={error} message={message} />
      {tabs}

      {activeTab === 'overview' ? (
        <OverviewPanel
          overview={overview}
          settings={settings}
          testEmail={testEmail}
          onTestEmailChange={setTestEmail}
          onRequestSendTest={() => setConfirmAction({ type: 'send-test' })}
          onRequestProcessQueue={() => setConfirmAction({ type: 'process-queue' })}
          testing={testing}
          processing={processing}
          loading={loading}
        />
      ) : null}

      {activeTab === 'policy' ? (
        <PolicyPanel
          settings={settings}
          onChange={setSettings}
          onSave={saveSettings}
          saving={saving}
        />
      ) : null}

      {activeTab === 'triggers' ? (
        <TriggersPanel
          triggers={overview?.triggers || []}
          loading={loading}
          onRequestToggle={(trigger, patch) =>
            setConfirmAction({ type: 'trigger', trigger, patch })
          }
        />
      ) : null}

      {activeTab === 'templates' ? (
        <TemplatesPanel
          templates={overview?.templates || []}
          loading={loading}
          saving={savingTemplate}
          onSave={saveTemplate}
        />
      ) : null}

      {activeTab === 'deliveries' ? (
        <DeliveriesPanel
          rows={deliveries}
          status={deliveryStatus}
          onStatusChange={setDeliveryStatus}
          onRefresh={() => loadDeliveries(deliveryStatus)}
          loading={deliveriesLoading}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmLabel}
        confirmVariant={confirmVariant}
        loading={processing || testing}
        onConfirm={onConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </PageShell>
  );
}
