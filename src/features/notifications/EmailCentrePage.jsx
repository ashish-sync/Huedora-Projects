import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageShell from '../../components/ui/PageShell.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { MODULE } from '../../shared/labels.js';
import ActivityPanel from './emailCentre/ActivityPanel.jsx';
import ClientMisPanel from './emailCentre/ClientMisPanel.jsx';
import OverviewPanel from './emailCentre/OverviewPanel.jsx';
import RulesPanel from './emailCentre/RulesPanel.jsx';
import SettingsPanel from './emailCentre/SettingsPanel.jsx';
import TemplatesPanel from './emailCentre/TemplatesPanel.jsx';
import {
  EMAIL_CENTRE_TABS,
  emailHealth,
  emptyEmailCentreSettings,
  parseEmailCentreTab,
  settingsChanged,
  settingsFromOverview,
} from './emailCentre/tabs.js';
import './emailCentre.css';
import './emailCentre/emailCentreLayout.css';

/** Scrolls only the tab strip, never the page. */
function showOpenTab(tab) {
  const strip = tab?.parentElement;
  if (strip) strip.scrollLeft = tab.offsetLeft - strip.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
}

export default function EmailCentrePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseEmailCentreTab(searchParams.get('tab'));
  const activityStatus = searchParams.get('status') || '';

  const [overview, setOverview] = useState(null);
  const [savedSettings, setSavedSettings] = useState(() => emptyEmailCentreSettings());
  const [draft, setDraft] = useState(() => emptyEmailCentreSettings());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [templateDirty, setTemplateDirty] = useState(false);
  const [misDirty, setMisDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState(null);

  const settingsDirty = settingsChanged(draft, savedSettings);
  const unsavedOnTab = (activeTab === 'settings' && settingsDirty)
    || (activeTab === 'templates' && templateDirty)
    || (activeTab === 'mis' && misDirty);

  const navigate = useCallback(
    (tab, extra = {}) => {
      const next = new URLSearchParams();
      if (tab !== 'overview') next.set('tab', tab);
      for (const [k, v] of Object.entries(extra)) if (v) next.set(k, v);
      setSearchParams(next, { replace: false });
      setMessage('');
    },
    [setSearchParams],
  );

  const goTo = (tab, extra) => {
    if (tab !== activeTab && unsavedOnTab) {
      setPendingTab({ tab, extra });
      return;
    }
    navigate(tab, extra);
  };

  const loadOverview = useCallback(async ({ keepDraft = false } = {}) => {
    setLoading(true);
    setError('');
    try {
      const res = await api('/email-center/overview');
      const data = res.data || {};
      const saved = settingsFromOverview(data);
      setOverview(data);
      setSavedSettings(saved);
      if (!keepDraft) setDraft(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!settingsDirty && !templateDirty && !misDirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [settingsDirty, templateDirty, misDirty]);

  async function run(kind, fn, success) {
    setBusy(kind);
    setError('');
    setMessage('');
    try {
      const result = await fn();
      setMessage(typeof success === 'function' ? success(result) : success);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy('');
    }
  }

  const saveSettings = () =>
    run('settings', async () => {
      await api('/email-center/settings', { method: 'PUT', body: draft });
      await loadOverview();
    }, 'Settings saved.');

  /** Turns sending on/off from the saved values, never from unsaved Settings edits. */
  const setSending = (enabled) =>
    run('sending', async () => {
      await api('/email-center/settings', { method: 'PUT', body: { ...savedSettings, enabled } });
      await loadOverview({ keepDraft: settingsDirty });
      if (settingsDirty) setDraft((d) => ({ ...d, enabled }));
    }, enabled ? 'Sending is on. Waiting emails will start going out.' : 'Sending is paused. New emails will wait in the queue.');

  const processQueue = () =>
    run('queue', async () => {
      const res = await api('/email-center/process-queue', { method: 'POST', body: {} });
      await loadOverview({ keepDraft: true });
      return res.data || {};
    }, (d) => (d.skipped
      ? 'Emails are already being sent right now. Refresh in a moment to see the result.'
      : `Done: ${d.sent || 0} sent, ${d.failed || 0} failed, ${d.deferred || 0} will retry later.`));

  const sendTest = (to) =>
    run('test', () => api('/email-center/test', { method: 'POST', body: { to } }), `Test email sent to ${to}. Check that inbox (and spam).`);

  const switchRule = (trigger, emailEnabled) =>
    run(`rule:${trigger.code}`, async () => {
      await api(`/email-center/triggers/${trigger.code}`, { method: 'PATCH', body: { emailEnabled } });
      await loadOverview({ keepDraft: true });
    }, `${trigger.name} turned ${emailEnabled ? 'on' : 'off'}.`);

  const saveTemplate = (template, body) =>
    run('template', async () => {
      await api(`/email-center/templates/${template.code}`, { method: 'PATCH', body });
      await loadOverview({ keepDraft: true });
    }, `Template saved: ${template.name}`);

  const restoreTemplate = (template) =>
    run('template', async () => {
      await api(`/email-center/templates/${template.code}/restore`, { method: 'POST', body: {} });
      await loadOverview({ keepDraft: true });
    }, `Original wording restored: ${template.name}`);

  const health = useMemo(() => emailHealth(overview, savedSettings), [overview, savedSettings]);

  const onHealthAction = () => {
    if (health.action === 'settings') goTo('settings');
    else if (health.action === 'activity-failed') goTo('activity', { status: 'failed' });
    else if (health.action === 'enable') setConfirm({ type: 'enable' });
  };

  const stats = overview?.stats || {};
  const tabCount = { activity: stats.failed || 0 };

  const confirmProps = (() => {
    if (confirm?.type === 'enable') {
      return {
        title: 'Turn sending on?',
        message: `${stats.queued || 0} waiting email(s) will start going out, up to ${savedSettings.dailyQuota} a day.`,
        confirmLabel: 'Turn sending on',
        confirmVariant: 'primary',
        onConfirm: async () => { setConfirm(null); await setSending(true); },
      };
    }
    if (confirm?.type === 'pause') {
      return {
        title: 'Pause sending?',
        message: 'Nothing will be emailed until you turn sending back on. New emails wait in the queue.',
        confirmLabel: 'Pause sending',
        confirmVariant: 'danger',
        onConfirm: async () => { setConfirm(null); await setSending(false); },
      };
    }
    if (confirm?.type === 'queue') {
      return {
        title: 'Send waiting emails now?',
        message: 'Sends up to 50 waiting emails immediately. Emails on hold stay until their time. This normally happens on its own.',
        confirmLabel: 'Send now',
        confirmVariant: 'primary',
        onConfirm: async () => { setConfirm(null); await processQueue(); },
      };
    }
    if (confirm?.type === 'test') {
      return {
        title: 'Send a test email?',
        message: `One test email will go to ${confirm.to}.`,
        confirmLabel: 'Send test',
        confirmVariant: 'primary',
        onConfirm: async () => { const to = confirm.to; setConfirm(null); await sendTest(to); },
      };
    }
    if (confirm?.type === 'rule') {
      const { trigger, on } = confirm;
      return {
        title: `${on ? 'Turn on' : 'Turn off'} “${trigger.name}”?`,
        message: on
          ? 'These emails will start going out again.'
          : 'New emails of this kind will not be created or sent. Any already waiting in the queue will still go out.',
        confirmLabel: on ? 'Turn on' : 'Turn off',
        confirmVariant: on ? 'primary' : 'danger',
        onConfirm: async () => {
          setConfirm(null);
          await switchRule(trigger, on);
        },
      };
    }
    return null;
  })();

  return (
    <PageShell
      className="email-centre-page"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Email Centre' }]}
      title="Email Centre"
      description="See whether email is working, what was sent, and choose what people get emailed about."
      actions={(
        <div className="ecx-header-actions">
          <span className={`ecx-status-chip tone-${health.tone}`} aria-live="polite">
            <span className="ecx-status-dot" aria-hidden="true" />
            {!overview ? 'Checking…' : health.action === 'settings' ? 'Not set up' : savedSettings.enabled ? 'Sending' : 'Paused'}
          </span>
          <Button variant="secondary" loading={loading} onClick={() => loadOverview({ keepDraft: true })}>
            Refresh
          </Button>
        </div>
      )}
    >
      <FeedbackAlerts error={error} success={message} />

      <nav className="ecx-tabs" role="tablist" aria-label="Email Centre sections">
        {EMAIL_CENTRE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            // On phones the tabs scroll sideways: keep the open one in view
            ref={activeTab === tab.id ? showOpenTab : undefined}
            className={`ecx-tab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => goTo(tab.id)}
          >
            {tab.label}
            {tabCount[tab.id] > 0 ? ' ' : null}
            {tabCount[tab.id] > 0 && <span className="ecx-tab__count">{tabCount[tab.id]}<span className="sr-only"> failed</span></span>}
            {tab.id === 'settings' && settingsDirty && <span className="ecx-tab__dot" title="Unsaved changes" aria-label="unsaved changes" />}
          </button>
        ))}
      </nav>

      {activeTab === 'overview' && (
        <OverviewPanel
          overview={overview}
          settings={savedSettings}
          health={health}
          loading={loading}
          busy={busy}
          onHealthAction={onHealthAction}
          onOpenActivity={(status) => goTo('activity', { status })}
          onOpenTab={goTo}
          onPause={() => setConfirm({ type: 'pause' })}
          onProcessQueue={() => setConfirm({ type: 'queue' })}
          onSendTest={(to) => setConfirm({ type: 'test', to })}
          defaultTestEmail={overview?.settings?.smtp?.user || overview?.settings?.smtp?.fromEmail || ''}
        />
      )}

      {activeTab === 'activity' && (
        <ActivityPanel
          status={activityStatus}
          stats={stats}
          onStatusChange={(status) => navigate('activity', { status })}
          onChanged={() => loadOverview({ keepDraft: true })}
        />
      )}

      {activeTab === 'mis' && <ClientMisPanel onDirtyChange={setMisDirty} userEmail={user?.email} />}

      {activeTab === 'rules' && (
        <RulesPanel
          triggers={overview?.triggers || []}
          templates={overview?.templates || []}
          loading={loading}
          busy={busy}
          emailSendingOn={savedSettings.enabled}
          onRequestToggle={(trigger, on) => setConfirm({ type: 'rule', trigger, on })}
          onOpenTemplate={(code) => goTo('templates', { template: code })}
        />
      )}

      {activeTab === 'templates' && (
        <TemplatesPanel
          templates={overview?.templates || []}
          triggers={overview?.triggers || []}
          loading={loading}
          saving={busy === 'template'}
          initialCode={searchParams.get('template') || ''}
          onSave={saveTemplate}
          onRestore={restoreTemplate}
          onDirtyChange={setTemplateDirty}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPanel
          overview={overview}
          draft={draft}
          saved={savedSettings}
          dirty={settingsDirty}
          loading={loading}
          saving={busy === 'settings'}
          onChange={setDraft}
          onSave={saveSettings}
          onDiscard={() => setDraft(savedSettings)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmProps)}
        {...(confirmProps || {})}
        loading={Boolean(busy)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={Boolean(pendingTab)}
        title="Leave without saving?"
        message="You have unsaved changes on this tab. They will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        confirmVariant="danger"
        onCancel={() => setPendingTab(null)}
        onConfirm={() => {
          const { tab, extra } = pendingTab;
          setPendingTab(null);
          if (activeTab === 'settings') setDraft(savedSettings);
          setTemplateDirty(false);
          navigate(tab, extra);
        }}
      />
    </PageShell>
  );
}
