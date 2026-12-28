import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageShell, { usePageTitle } from '../../components/ui/PageShell.jsx';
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
  { id: 'settings', label: 'Settings' },
];
const LIST_POLL_MS = 10_000;
const LIST_SIZE = 100;
const SUCCESS_MS = 5000;

export default function WhatsAppCentrePage() {
  usePageTitle('WhatsApp Centre');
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
  const [total, setTotal] = useState(0);
  /** The open conversation when a filter or its age keeps it off the list, for example from an alert. */
  const [linked, setLinked] = useState(null);
  const [listLoading, setListLoading] = useState(true);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 350);
  const [filter, setFilter] = useState('all');
  const [group, setGroup] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeRecipient, setComposeRecipient] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  /** Opening a conversation adds a step, so the phone's Back button returns to the list. */
  const setParams = (changes, { replace = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace });
  };

  const loadOverview = useCallback(() => whatsappApi.overview().then((r) => setOverview(r.data)).catch((e) => setError(e.message)), []);
  const loadTemplates = useCallback(() => whatsappApi.templates().then((r) => setTemplates(r.data || [])).catch((e) => setError(e.message)), []);
  /** Only the latest request may fill the list: an older, slower one would undo a search. */
  const listRequest = useRef(0);
  const loadConversations = useCallback(async ({ quiet = false } = {}) => {
    listRequest.current += 1;
    const request = listRequest.current;
    if (!quiet) setListLoading(true);
    try {
      const r = await whatsappApi.conversations({ q: debouncedQuery, unread: filter === 'unread' ? 'true' : '', waiting: filter === 'waiting' ? 'true' : '', group, limit: LIST_SIZE });
      if (request !== listRequest.current) return;
      setConversations(r.data || []);
      setTotal(r.meta?.total || 0);
    } catch (e) {
      if (!quiet && request === listRequest.current) setError(e.message);
    } finally {
      if (request === listRequest.current) setListLoading(false);
    }
  }, [debouncedQuery, filter, group]);

  useEffect(() => {
    loadOverview();
    loadTemplates();
  }, [loadOverview, loadTemplates]);

  useEffect(() => {
    loadConversations();
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      loadConversations({ quiet: true });
      loadOverview();
    }, LIST_POLL_MS);
    return () => window.clearInterval(t);
  }, [loadConversations, loadOverview]);

  useEffect(() => {
    if (!success) return undefined;
    const t = window.setTimeout(() => setSuccess(''), SUCCESS_MS);
    return () => window.clearTimeout(t);
  }, [success]);

  const listed = useMemo(() => conversations.find((c) => c.id === activeId) || null, [conversations, activeId]);
  useEffect(() => {
    if (!activeId || listed) return undefined;
    let cancelled = false;
    whatsappApi.conversation(activeId)
      .then((r) => !cancelled && setLinked(r.data))
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; };
    // Read again with the list, so its reply window and "Needs reply" stay right.
  }, [activeId, listed, conversations]);
  const active = listed || (linked?.id === activeId ? linked : null);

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
      setSuccess(`${r.data.upserted} templates checked with Meta.`);
      await Promise.all([loadTemplates(), loadOverview()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSyncing(false);
    }
  }

  const sendingOn = !overview || overview.settings.enabled;
  const waiting = overview?.counts?.waitingConversations || 0;

  return (
    <PageShell hideChrome className={`wa-page${tab === 'inbox' ? ' wa-page--inbox' : ''}${tab === 'inbox' && activeId ? ' has-chat' : ''}`}>
      <div className="wa-bar">
        <h1>WhatsApp Centre</h1>
        <div className="wa-tabs" role="tablist" aria-label="WhatsApp Centre sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'is-active' : ''}
              onClick={() => setParams({ tab: t.id === 'inbox' ? '' : t.id })}
            >
              {t.label}
              {t.id === 'inbox' && waiting > 0 && <span className="wa-count" aria-label={`${waiting} need a reply`}>{waiting}</span>}
            </button>
          ))}
        </div>
        <div className="wa-bar__end">
          {!sendingOn && (canManage
            ? <button type="button" className="wa-pill wa-pill--warn" title="Zen and your team cannot answer anyone. Open Settings to switch it on." onClick={() => setParams({ tab: 'settings' })}>Sending is off</button>
            : <span className="wa-pill wa-pill--warn" title="Zen and your team cannot answer anyone. Ask an admin to switch it on.">Sending is off</span>)}
          {sendingOn && overview && !overview.readyToSend && (
            <span className="wa-pill wa-pill--warn" title="Messages wait here until an admin finishes the setup.">Not connected yet</span>
          )}
          {overview?.config?.provider === 'mock' && <span className="wa-pill" title="Messages do not reach real phones.">Test mode</span>}
          {canSend && <Button size="compact" className="wa-bar__new" aria-label="New message" onClick={() => openCompose(null)}><Plus size={16} aria-hidden="true" /> <span className="wa-bar__label">New message</span></Button>}
        </div>
      </div>
      <FeedbackAlerts error={error} success={success} />

      {tab === 'inbox' && (
        <div className={`wa-inbox${activeId ? ' is-open' : ''}`}>
          <ConversationList
            conversations={conversations}
            total={total}
            activeId={activeId}
            onSelect={(c) => setParams({ c: c.id }, { replace: Boolean(activeId) })}
            loading={listLoading}
            query={query}
            onQueryChange={setQuery}
            filter={filter}
            onFilterChange={setFilter}
            waitingCount={waiting}
            group={group}
            onGroupChange={setGroup}
            waitingByGroup={overview?.counts?.waitingByGroup}
            limited={overview?.limited}
          />
          <ConversationThread
            conversation={active}
            sendingOn={sendingOn}
            onBack={() => setParams({ c: '' })}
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
            setSuccess('Message on its way.');
            loadConversations({ quiet: true });
            setParams({ tab: '', ...(msg?.conversationId ? { c: msg.conversationId } : {}) });
          }}
        />
      )}
    </PageShell>
  );
}
