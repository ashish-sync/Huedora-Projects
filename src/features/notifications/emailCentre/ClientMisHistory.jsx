import { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import DataTable, { CellStatus, CellText } from '../../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { api } from '../../../shared/api.js';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { historyRows, sentMessage, statusOf } from './clientMisStatus.js';
import CloseButton from '../../../components/ui/CloseButton.jsx';

const COLUMNS = [
  {
    key: 'when',
    label: 'When',
    width: '19%',
    render: ({ run, email }) => (
      <div className="cell-text">
        <span>{formatDateTime(email?.sentAt || run.startedAt)}</span>
        <span className="muted">{run.kind === 'scheduled' ? 'Automatic' : `By ${run.startedByEmail}`}</span>
      </div>
    ),
  },
  {
    key: 'to',
    label: 'Sent to',
    width: '29%',
    render: ({ run, email }) => (email ? (
      <CellText sub={email.cc.length ? `CC: ${email.cc.join(', ')}` : null}>
        {run.practiceTo ? `${run.practiceTo} (practice, for ${email.to.join(', ')})` : email.to.join(', ')}
      </CellText>
    ) : 'Nobody'),
  },
  {
    key: 'camps',
    label: 'Camps',
    width: '23%',
    render: ({ run, email }) => (
      <div className="cell-text">
        <span>{email ? `${email.programmes}: ${email.campCount}` : 'All programmes'}</span>
        <span className="muted">{run.periodLabel}</span>
      </div>
    ),
  },
  {
    key: 'status',
    label: 'Status',
    width: '23%',
    render: ({ status, error }) => (
      <div className="cell-text">
        <span><CellStatus tone={statusOf(status).tone}>{statusOf(status).label}</CellStatus></span>
        {error ? <span className="ecx-error-text">{error}</span> : null}
      </div>
    ),
  },
];

/** What went out for one client, email by email, with a way to send a failed one again. */
export default function ClientMisHistory({ schedule, onClose }) {
  const [runs, setRuns] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [again, setAgain] = useState(null);
  const [busy, setBusy] = useState(false);
  const id = schedule?._id;

  const load = useCallback(async () => {
    try {
      const { data } = await api(`/client-mis/${id}/history`);
      setRuns(data || []);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setRuns(null);
    setError('');
    setMessage('');
    load();
  }, [id, load]);

  if (!schedule) return null;

  const sendAgain = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api(`/client-mis/${id}/send-again`, {
        method: 'POST', body: { runId: again.run._id, key: again.email?.key || '' },
      });
      setMessage(sentMessage(data));
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setAgain(null);
    }
  };

  return (
    <ModalShell open onClose={onClose} titleId="ecx-mis-history" panelClassName="modal-card ecx-detail ecx-mis-history">
      <header className="ecx-detail__head">
        <h2 id="ecx-mis-history">Sending history: {schedule.clientName}</h2>
        <CloseButton onClick={onClose} />
      </header>
      <FeedbackAlerts error={error} success={message} />
      <DataTable
        label="Emails sent"
        minWidth={760}
        cards={false}
        columns={COLUMNS}
        rows={historyRows(runs || [])}
        rowKey={(row) => row.id}
        rowName={(row) => `${formatDateTime(row.run.startedAt)} ${row.email?.programmes || ''}`}
        loading={!runs && !error}
        actions={(row) => (row.canSendAgain ? [{ label: 'Send again', icon: Send, onClick: () => setAgain(row) }] : [])}
        empty={{ title: 'Nothing sent yet', description: 'Test emails are not listed here.' }}
      />
      <footer className="ecx-detail__foot">
        <Button variant="secondary" onClick={load}>Refresh</Button>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </footer>
      <ConfirmDialog
        open={Boolean(again)}
        title="Send this again?"
        message={[
          again?.status === 'unknown' ? 'The first one may have arrived, so they could get it twice.' : '',
          again?.run.practiceTo
            ? `This is a practice site, so it goes to you and not to ${again.email?.to.join(', ') || 'the client'}.`
            : `A fresh MIS, up to today, goes to ${again?.email?.to.join(', ') || 'everyone on this MIS'}.`,
        ].filter(Boolean).join(' ')}
        confirmLabel="Send again"
        confirmVariant="primary"
        loading={busy}
        onCancel={() => setAgain(null)}
        onConfirm={sendAgain}
      />
    </ModalShell>
  );
}
