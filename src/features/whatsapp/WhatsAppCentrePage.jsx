import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageShell from '../../components/ui/PageShell.jsx';
import Button from '../../components/ui/Button.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { useAuth } from '../../shared/auth.jsx';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { whatsappApi } from './whatsappApi.js';
import { WA_PERMS } from './whatsappUtils.js';
import ConversationList from './components/ConversationList.jsx';
import ConversationThread from './components/ConversationThread.jsx';
import ComposeMessageDialog from './components/ComposeMessageDialog.jsx';
import TemplatesPanel from './components/TemplatesPanel.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';
import './whatsapp.css';

const TABS = [
  { id: 'inbox', label: 'Conversations' },
  { id: 'templates', label: 'Templates' },
  { id: 'settings', label: 'Settings & health' },
];
const LIST_POLL_MS = 10_000;

export default function WhatsAppCentrePage() {
  const { can } = useAuth();
  const canSend = can(WA_PERMS.SEND);
  const canManage = can(WA_PERMS.MANAGE);
  const canSeePii = can(WA_PERMS.PII);
  const canSendExternal = can(WA_PERMS.SEND_EXTERNAL);

  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'inbox';
  const activeId = searchParams.get('c') || '';

  const [overview, setOverview] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 350);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeRecipient, setComposeRecipient] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const loadOverview = useCallback(() => whatsappApi.overview().then((r) => setOverview(r.data)).catch((e) => setError(e.message)), []);
  const loadTemplates = useCallback(() => whatsappApi.templates().then((r) => setTemplates(r.data || [])).catch((e) => setError(e.message)), []);
  const loadConversations = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setListLoading(true);
    try {
      const r = await whatsappApi.conversations({ q: debouncedQuery, unread: unreadOnly ? 'true' : '', limit: 50 });
      setConversations(r.data || []);
    } catch (e) {
      if (!quiet) setError(e.message);
    } finally {
      if (!quiet) setListLoading(false);
    }
  }, [debouncedQuery, unreadOnly]);

  useEffect(() => {
    loadOverview();
    loadTemplates();
  }, [loadOverview, loadTemplates]);

  useEffect(() => {
    loadConversations();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadConversations({ quiet: true });
    }, LIST_POLL_MS);
    return () => window.clearInterval(t);
  }, [loadConversations]);

  const active = useMemo(() => conversations.find((c) => c.id === activeId) || null, [conversations, activeId]);

  function openCompose(recipient = null) {
    setComposeRecipient(recipient);
    setComposeOpen(true);
  }

  async function saveSettings(patch) {
    setSaving(true);
    setError('');
    try {
      await whatsappApi.updateSettings(patch);
      setSuccess('Settings saved.');
      await loadOverview();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function syncTemplates() {
    setSyncing(true);
    setError('');
    try {
      const r = await whatsappApi.syncTemplates();
      setSuccess(`Synced ${r.data.upserted} template(s).`);
      await loadTemplates();
    } catch (e) {
      setError(e.message);
    } finally {
      setSyncing(false);
    }
  }

  const notReady = overview && !overview.readyToSend;

  return (
    <PageShell
      title="WhatsApp Centre"
      description="Permission-based WhatsApp messaging through the official Meta Cloud API"
      actions={canSend ? <Button onClick={() => openCompose(null)}><Plus size={16} aria-hidden="true" /> New message</Button> : null}
    >
      <FeedbackAlerts error={error} success={success} />
      {notReady && (
        <FeedbackAlerts
          warning={overview.settings.enabled
            ? 'Meta credentials are not configured — messages stay queued until an admin completes setup.'
            : 'WhatsApp sending is switched off. New messages are blocked until an admin switches it on in Settings.'}
        />
      )}
      {overview?.config?.provider === 'mock' && (
        <FeedbackAlerts info="Test mode: the mock provider is active, so messages are not delivered to real phones." />
      )}

      <div className="wa-tabs" role="tablist" aria-label="WhatsApp Centre sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'is-active' : ''}
            onClick={() => setParam('tab', t.id === 'inbox' ? '' : t.id)}
          >
            {t.label}
            {t.id === 'inbox' && overview?.counts?.unreadConversations > 0 && (
              <span className="wa-badge">{overview.counts.unreadConversations}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'inbox' && (
        <div className="wa-inbox">
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            onSelect={(c) => setParam('c', c.id)}
            loading={listLoading}
            query={query}
            onQueryChange={setQuery}
            unreadOnly={unreadOnly}
            onUnreadOnlyChange={setUnreadOnly}
          />
          <ConversationThread
            conversation={active}
            canSend={canSend}
            canManage={canManage}
            canSeePii={canSeePii}
            onUseTemplate={(c) => openCompose({ waContactId: c.contact?.id, displayName: c.contact?.displayName || c.contact?.phoneMasked })}
            onChanged={() => {
              loadConversations({ quiet: true });
              loadOverview();
            }}
          />
        </div>
      )}

      {tab === 'templates' && (
        <TemplatesPanel templates={templates} canManage={canManage} syncing={syncing} onSync={syncTemplates} />
      )}

      {tab === 'settings' && (
        <SettingsPanel
          overview={overview}
          canManage={canManage}
          saving={saving}
          onSave={saveSettings}
          onResume={async () => {
            await whatsappApi.resumeDispatcher().catch((e) => setError(e.message));
            loadOverview();
          }}
        />
      )}

      {canSend && (
        <ComposeMessageDialog
          open={composeOpen}
          onClose={() => setComposeOpen(false)}
          templates={templates}
          canSendExternal={canSendExternal}
          initialRecipient={composeRecipient}
          onSent={(msg) => {
            setComposeOpen(false);
            setSuccess('Message queued for sending.');
            loadConversations({ quiet: true });
            if (msg?.conversationId) setParam('c', msg.conversationId);
            if (tab !== 'inbox') setParam('tab', '');
          }}
        />
      )}
    </PageShell>
  );
}
