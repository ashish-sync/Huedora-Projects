import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatDateTime } from '../../shared/dateFormat.js';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';

const STATUS = {
  PENDING: { label: 'Pending', tone: 'warn' },
  APPROVED: { label: 'Approved', tone: 'ok' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

export default function PicklistApprovalsPage({ embedded = false } = {}) {
  const { can } = useAuth();
  const canApprove =
    can('logistics:master') || can('logistics:write') || can('agreements:write') || can('*');

  const [rows, setRows] = useState([]);
  const [registry, setRegistry] = useState([]);
  const [status, setStatus] = useState('PENDING');
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState('');
  const [rejectingId, setRejectingId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [loading, setLoading] = useState(false);

  const load = () => {
    if (!canApprove) return;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) params.set('status', status);
    if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
    return api(`/picklists/suggestions?${params}`)
      .then((r) => {
        setRows(r.data || []);
        setMeta(r.meta || { page, limit, total: 0, pages: 0 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    api('/picklists/registry')
      .then((r) => setRegistry(r.data || []))
      .catch(() => setRegistry([]));
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, status, debouncedQ]);

  const labelFor = (key) => registry.find((r) => r.key === key)?.label || key;

  const act = async (id, action) => {
    if (action === 'reject') {
      setRejectingId(id);
      setRejectReason('');
      return;
    }
    setBusyId(id);
    setError('');
    setMsg('');
    try {
      await api(`/picklists/suggestions/${id}/${action}`, {
        method: 'POST',
        body: {},
      });
      setMsg('Value approved and added to dropdown.');
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingId) return;
    const id = rejectingId;
    const reason = rejectReason;
    setRejectingId('');
    setRejectReason('');
    setBusyId(id);
    setError('');
    setMsg('');
    try {
      await api(`/picklists/suggestions/${id}/reject`, {
        method: 'POST',
        body: { reason },
      });
      setMsg('Suggestion rejected.');
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  if (!canApprove) {
    return <p className="muted">You do not have permission to approve dropdown values.</p>;
  }

  return (
    <div className={embedded ? '' : 'card'}>
      {!embedded && <h3 style={{ marginTop: 0 }}>Picklist approvals</h3>}
      <p className="muted" style={{ marginTop: 0 }}>
        Custom values entered via “Other” appear here. Approve to add them to the shared dropdown.
      </p>

      {(error || msg) && <FeedbackAlerts error={error} message={msg} />}

      <MasterFilterShell
        actions={
          <button className="btn secondary btn-compact" type="button" onClick={load} disabled={loading}>
            Refresh
          </button>
        }
      >
        <MasterSearchField
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Search value, dropdown, or source…"
          aria-label="Search picklist suggestions"
        />
        <AdaptiveSelect
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="">All statuses</option>
        </AdaptiveSelect>
      </MasterFilterShell>

      <DataTable
        label="Picklist suggestions"
        rows={rows}
        loading={loading}
        rowName={(r) => r.value}
        columns={[
          {
            key: 'value',
            label: 'Value',
            width: '28%',
            render: (r) => (
              <CellText strong sub={r.status === 'REJECTED' && r.rejectReason ? `Reason: ${r.rejectReason}` : ''}>
                {r.value}
              </CellText>
            ),
          },
          { key: 'list', label: 'Dropdown', render: (r) => <CellText>{labelFor(r.picklistKey)}</CellText> },
          {
            key: 'status',
            label: 'Status',
            width: '12%',
            render: (r) => <CellStatus tone={STATUS[r.status]?.tone}>{STATUS[r.status]?.label || r.status}</CellStatus>,
          },
          { key: 'source', label: 'Source', render: (r) => <CellText>{r.source}</CellText> },
          {
            key: 'requested',
            label: 'Requested',
            render: (r) => <CellText>{r.createdAt ? formatDateTime(r.createdAt) : ''}</CellText>,
          },
        ]}
        actionsMenu
        actions={(r) =>
          r.status === 'PENDING'
            ? [
                { label: 'Approve', icon: Check, disabled: busyId === r._id, onClick: () => act(r._id, 'approve') },
                {
                  label: 'Reject',
                  icon: X,
                  danger: true,
                  disabled: busyId === r._id,
                  onClick: () => act(r._id, 'reject'),
                },
              ]
            : []
        }
        empty={{ title: `No suggestions${status ? ` with status ${STATUS[status]?.label || status}` : ''}` }}
        pagination={{
          page: meta.page || page,
          limit,
          total: meta.total || 0,
          pages: meta.pages || 0,
          onPageChange: setPage,
          onLimitChange: (n) => {
            setLimit(n);
            setPage(1);
          },
        }}
      />

      <ConfirmDialog
        open={Boolean(rejectingId)}
        title="Reject Suggestion"
        message={`Reject “${rows.find((r) => r._id === rejectingId)?.value || 'this value'}”? It will not be added to the dropdown.`}
        confirmLabel="Reject"
        onConfirm={handleConfirmReject}
        onCancel={() => setRejectingId('')}
      >
        <div className="field">
          <label htmlFor="picklist-reject-reason">Reason (optional, shared with the person who suggested it)</label>
          <textarea
            id="picklist-reject-reason"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
