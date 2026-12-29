import { useCallback, useEffect, useState } from 'react';
import { Eye, History, MailCheck, Pause, Pencil, Play, Plus, Send, Trash2 } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import DataTable, { CellStatus, CellText } from '../../../components/ui/DataTable.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../../components/ui/DeleteConfirmDialog.jsx';
import FeedbackBanner, { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { api } from '../../../shared/api.js';
import { formatDateTime } from '../../../shared/dateFormat.js';
import ClientMisForm from './ClientMisForm.jsx';
import ClientMisHistory from './ClientMisHistory.jsx';
import ClientMisPreview from './ClientMisPreview.jsx';
import { scheduleToDraft } from './clientMisDraft.js';
import { goesTo, sentMessage, statusOf } from './clientMisStatus.js';

const people = ({ to, cc }) => [...to, ...cc.map((email) => `${email} (CC)`)].join(', ');
const MAX_SHOWN = 3;
/** The server sends up to this many parts of a split MIS in one test. */
const MAX_TEST_EMAILS = 5;

const COLUMNS = [
  {
    key: 'client',
    label: 'Client',
    width: '26%',
    render: (row) => <CellText strong sub={row.programmeLabel}>{row.clientName}</CellText>,
  },
  { key: 'timing', label: 'When', width: '20%', render: (row) => <CellText sub={row.nextAt ? `Next: ${formatDateTime(row.nextAt)}` : 'Not sending'}>{row.timing}</CellText> },
  {
    key: 'to',
    label: 'Goes to',
    width: '28%',
    render: (row) => (
      <div className="cell-text">
        {row.emails.slice(0, MAX_SHOWN).map((email) => (
          <span key={`${email.isFull}${email.programmes}`}>
            {people(email)} <span className="muted">gets {email.isFull ? 'all camps' : email.programmes}</span>
          </span>
        ))}
        {row.emails.length > MAX_SHOWN ? <span className="muted">and {row.emails.length - MAX_SHOWN} more. See Preview.</span> : null}
        {row.warnings.map((warning) => <span key={warning} className="ecx-error-text">{warning}</span>)}
      </div>
    ),
  },
  {
    key: 'last',
    label: 'Last sent',
    width: '16%',
    render: ({ lastRun, lastTestAt }) => (
      <div className="cell-text">
        {lastRun ? <span>{formatDateTime(lastRun.startedAt)}</span> : <span className="muted">Not sent yet</span>}
        {lastRun ? <span><CellStatus tone={statusOf(lastRun.status).tone}>{statusOf(lastRun.status).label}</CellStatus></span> : null}
        <span className="muted">{lastTestAt ? `Tested ${formatDateTime(lastTestAt)}` : 'Needs a test'}</span>
      </div>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    width: '10%',
    render: (row) => (row.status === 'active'
      ? <CellStatus tone="ok">Active</CellStatus>
      : <CellStatus tone="neutral">Paused</CellStatus>),
  },
];

/** MIS emails for clients: the list, and the form to add or change one. */
export default function ClientMisPanel({ onDirtyChange, userEmail = '' }) {
  const [rows, setRows] = useState([]);
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  /** The MIS on the form: { id, draft }. */
  const [editing, setEditing] = useState(null);
  const [previewing, setPreviewing] = useState(null);
  const [testing, setTesting] = useState(null);
  const [removing, setRemoving] = useState(null);
  /** What to confirm: { row, kind: 'on' | 'off' | 'send' }. */
  const [asking, setAsking] = useState(null);
  const [historyOf, setHistoryOf] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, choices] = await Promise.all([api('/client-mis'), api('/client-mis/options')]);
      setRows(list.data || []);
      setOptions(choices.data);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn, done) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await fn();
      setMessage(done(data));
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setTesting(null);
      setRemoving(null);
      setAsking(null);
    }
  };

  const openForm = (next) => {
    setMessage('');
    setError('');
    setEditing(next);
  };

  if (editing && options) {
    return (
      <ClientMisForm
        id={editing.id}
        active={editing.active}
        initial={editing.draft}
        options={options}
        onDirtyChange={onDirtyChange}
        onCancel={() => setEditing(null)}
        onSaved={async (saved) => {
          setEditing(null);
          const kept = saved.stillWaiting
            ? ` ${saved.stillWaiting === 1 ? '1 email already waiting was' : `${saved.stillWaiting} emails already waiting were`} made before this change. If it is wrong, cancel it in Sending history.`
            : '';
          setMessage((saved.status === 'active'
            ? `MIS saved for ${saved.clientName}. It stays on, so the next email uses your changes. Check the Preview.`
            : `MIS saved for ${saved.clientName}. Send yourself a test, then turn it on.`) + kept);
          await load();
        }}
      />
    );
  }

  const addButton = (
    <Button disabled={!options} onClick={() => openForm({ id: '', draft: { ...options.defaults } })}>
      <Plus size={16} aria-hidden="true" />
      Add client MIS
    </Button>
  );

  const choices = {
    on: {
      title: `Turn on the MIS for ${asking?.row.clientName}?`,
      message: `${asking?.row.timing}. `,
      confirmLabel: 'Turn on',
      run: (row) => act(
        () => api(`/client-mis/${row._id}/status`, { method: 'POST', body: { status: 'active' } }),
        (data) => `The MIS for ${data.clientName} is on. Next: ${formatDateTime(data.nextAt)}.`,
      ),
    },
    off: {
      title: `Pause the MIS for ${asking?.row.clientName}?`,
      message: 'Nothing more goes out until you turn it on again. Emails still waiting are stopped.',
      confirmLabel: 'Pause',
      run: (row) => act(
        () => api(`/client-mis/${row._id}/status`, { method: 'POST', body: { status: 'paused' } }),
        (data) => `The MIS for ${data.clientName} is paused.`,
      ),
    },
    send: {
      title: `Send the ${asking?.row.clientName} MIS now?`,
      message: asking?.row.status === 'active' ? 'This is extra: the automatic one still goes out at its time. ' : '',
      confirmLabel: 'Send now',
      run: (row) => act(() => api(`/client-mis/${row._id}/send`, { method: 'POST', body: {} }), sentMessage),
    },
  };
  const choice = asking && choices[asking.kind];

  return (
    <div className="ecx-stack">
      <div className="ecx-toolbar">
        <p className="muted ecx-intro">
          The camp report each client gets by email. Preview it, send yourself a test, then turn it on.
          {options ? ` If one cannot be sent, ${options.alertTo} is told.` : ''}
        </p>
        {addButton}
      </div>
      <FeedbackAlerts error={error} success={message} />
      {options && !options.live ? (
        <FeedbackBanner variant="info">
          Practice site: nothing here goes to clients. Every MIS comes to the admin who turned it on or sent it.
        </FeedbackBanner>
      ) : null}
      {options && !options.sending.enabled ? (
        <FeedbackBanner variant="warning">Email sending is turned off, so no MIS goes out. Turn it on under Settings.</FeedbackBanner>
      ) : null}
      <DataTable
        label="Client MIS emails"
        columns={COLUMNS}
        rows={rows}
        loading={loading && !rows.length}
        rowName={(row) => row.clientName}
        actions={(row) => [
          { label: 'Preview', icon: Eye, onClick: () => setPreviewing(scheduleToDraft(row)) },
          { label: 'Send test to me', icon: MailCheck, onClick: () => setTesting(row) },
          row.status === 'active'
            ? { label: 'Pause', icon: Pause, onClick: () => setAsking({ row, kind: 'off' }) }
            : { label: 'Turn on', icon: Play, onClick: () => setAsking({ row, kind: 'on' }) },
          { label: 'Send now', icon: Send, onClick: () => setAsking({ row, kind: 'send' }) },
          { label: 'Sending history', icon: History, onClick: () => setHistoryOf(row) },
          { label: 'Edit', icon: Pencil, onClick: () => openForm({ id: row._id, active: row.status === 'active', draft: scheduleToDraft(row) }) },
          { label: 'Delete', icon: Trash2, danger: true, onClick: () => setRemoving(row) },
        ]}
        empty={{ title: 'No client MIS yet', description: 'Add one to choose the client, the timing and what they receive.' }}
      />

      <ClientMisPreview draft={previewing} onClose={() => setPreviewing(null)} />
      <ClientMisHistory
        schedule={historyOf}
        onClose={() => {
          setHistoryOf(null);
          load();
        }}
      />
      <ConfirmDialog
        open={Boolean(asking)}
        title={choice?.title}
        message={choice ? `${choice.message}${asking.kind === 'off' ? '' : goesTo(asking.row, options, userEmail)}` : ''}
        confirmLabel={choice?.confirmLabel}
        confirmVariant="primary"
        loading={busy}
        onCancel={() => setAsking(null)}
        onConfirm={() => choice.run(asking.row)}
      />
      <ConfirmDialog
        open={Boolean(testing)}
        title="Send a test to yourself?"
        message={`${testing?.emails.length > 1
          ? `The ${testing.clientName} MIS is split into ${testing.emails.length} emails. ${testing.emails.length > MAX_TEST_EMAILS ? `The first ${MAX_TEST_EMAILS}` : 'All of them'} go`
          : `One copy of the ${testing?.clientName} MIS goes`} to ${userEmail || 'your login email'}. The client, To and CC addresses do not get it.`}
        confirmLabel="Send test"
        confirmVariant="primary"
        loading={busy}
        onCancel={() => setTesting(null)}
        onConfirm={() => act(
          () => api(`/client-mis/${testing._id}/test`, { method: 'POST', body: {} }),
          (data) => `${data.sent} of ${data.total} test ${data.total === 1 ? 'email' : 'emails'} sent to ${data.to} for ${data.periodLabel}. Check that inbox (and spam).`,
        )}
      />
      <DeleteConfirmDialog
        open={Boolean(removing)}
        title={`Delete the MIS for ${removing?.clientName}?`}
        message="Its timing, recipients and format will be removed, and it stops sending. Camps are not affected."
        confirmLabel="Delete MIS"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={(reason) => act(
          () => api(`/client-mis/${removing._id}`, { method: 'DELETE', body: deletionReasonBody(reason) }),
          () => `MIS deleted for ${removing.clientName}.`,
        )}
      />
    </div>
  );
}
