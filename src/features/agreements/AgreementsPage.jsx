import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, CircleCheck, Mail, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { api, downloadExcel } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { MODULE, FILTER, ACTION } from '../../shared/labels.js';
import { formatDateTime } from '../../shared/dateFormat.js';
import PageShell from '../../components/ui/PageShell.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import { displayAgreementDocumentName } from './documentFileName.js';
import { AGREEMENT_STATUS_META as STATUS_META } from './agreementsMeta.js';
import HeldEmailNotice from '../notifications/HeldEmailNotice.jsx';

const DOCUMENT_COLUMNS = [
  {
    key: 'document',
    label: 'Document',
    width: '26%',
    render: (a) => (
      <CellText strong code sub={a.agreementNumber}>
        {displayAgreementDocumentName(a.title, 'Untitled')}
      </CellText>
    ),
  },
  {
    key: 'type',
    label: 'Type',
    width: '12%',
    render: (a) => <CellText>{a.type === 'TEMPORARY_OWNERSHIP' ? 'Temporary ownership' : 'Lease'}</CellText>,
  },
  {
    key: 'party',
    label: 'Counterparty',
    render: (a) => <CellText sub={a.partyEmail}>{a.partyName}</CellText>,
  },
  {
    key: 'signers',
    label: 'Signers',
    width: '8%',
    render: ({ signers = [] }) => {
      const done = signers.filter((s) => s.status === 'SIGNED' || s.status === 'ACKNOWLEDGED').length;
      return <CellText>{signers.length ? `${done}/${signers.length}` : '-'}</CellText>;
    },
  },
  {
    key: 'status',
    label: 'Status',
    width: '13%',
    render: (a) => {
      const meta = STATUS_META[a.status] || { label: a.status, tone: 'neutral' };
      return <CellStatus tone={meta.tone}>{meta.label}</CellStatus>;
    },
  },
  {
    key: 'updated',
    label: 'Updated',
    width: '13%',
    render: (a) => <CellText>{a.updatedAt ? formatDateTime(a.updatedAt) : '-'}</CellText>,
  },
];

/** The next step a document's status allows; off, with the reason, when it isn't ready yet. */
function statusAction(a, onPick) {
  if (a.status === 'ACTIVE') {
    return { label: 'Terminate', icon: Ban, danger: true, onClick: () => onPick(a, 'terminate') };
  }
  const ready = a.status === 'COMPLETED';
  return {
    label: 'Activate',
    icon: CircleCheck,
    disabled: !ready,
    hint: ready
      ? undefined
      : a.status === 'TERMINATED'
        ? 'This document has been terminated'
        : 'Available once everyone has signed or acknowledged',
    onClick: () => onPick(a, 'activate'),
  };
}

export default function AgreementsPage() {
  const { can, canDelete } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [error, setError] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [listLoading, setListLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [emailTarget, setEmailTarget] = useState(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [whatsappTarget, setWhatsappTarget] = useState(null);
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const [heldEmail, setHeldEmail] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const canDeleteDocuments = canDelete();
  const canWriteDocuments = can('agreements:write');

  useEffect(() => {
    setStatus(searchParams.get('status') || '');
  }, [searchParams]);

  const setFilter = (next) => {
    const value = next || '';
    setStatus(value);
    setPage(1);
    if (value) setSearchParams({ status: value });
    else setSearchParams({});
  };

  const loadStats = () => {
    api('/agreements/stats')
      .then((st) => setStats(st.data))
      .catch(() => {});
  };

  const load = () => {
    setListLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    api(`/agreements?${params}`)
      .then((list) => {
        setRows(list.data);
        setListMeta(list.meta || { page, limit, total: 0, pages: 0 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setListLoading(false));
  };

  const downloadMaster = async () => {
    setError('');
    setExportBusy(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (status) params.set('status', status);
      const qs = params.toString();
      await downloadExcel(`/agreements/export${qs ? `?${qs}` : ''}`, 'Documents.xlsx');
    } catch (err) {
      setError(err.message);
    } finally {
      setExportBusy(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, page, limit]);

  const pipeline = useMemo(
    () => [
      { key: 'DRAFT', label: 'Drafts', value: stats?.DRAFT || 0 },
      {
        key: 'SENT,PARTIALLY_SIGNED',
        label: 'Pending signature',
        value: (stats?.SENT || 0) + (stats?.PARTIALLY_SIGNED || 0),
      },
      { key: 'TERMINATED', label: 'Terminated', value: stats?.TERMINATED || 0 },
      { key: 'ACTIVE', label: 'Active', value: stats?.ACTIVE || 0 },
    ],
    [stats]
  );

  const filteredEmpty = !rows.length && (!!status || !!q.trim());

  const requestDeleteDocument = (agreement) => {
    if (!canDeleteDocuments || !agreement?._id) return;
    setDeleteTarget(agreement);
  };

  const handleConfirmDeleteDocument = async (deletionReason) => {
    if (!deleteTarget?._id || !canDeleteDocuments) return;
    setDeleteBusy(true);
    setError('');
    try {
      await api(`/agreements/${deleteTarget._id}/delete`, {
        method: 'POST',
        body: deletionReasonBody(deletionReason),
      });
      setDeleteTarget(null);
      loadStats();
      load();
    } catch (e) {
      setError(e.message || 'Could not delete document');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleConfirmEmailDocument = async () => {
    if (!emailTarget?._id || !canWriteDocuments) return;
    setEmailBusy(true);
    setError('');
    setEmailMsg('');
    try {
      const res = await api(`/agreements/${emailTarget._id}/email`, { method: 'POST', body: {} });
      const delivery = res?.data?.emailDelivery;
      setHeldEmail(delivery?.heldUntil ? delivery : null);
      if (!delivery?.heldUntil) setEmailMsg(
        delivery?.queue?.sent > 0
          ? `Emailed “${emailTarget.title || emailTarget.agreementNumber}” to ${delivery.to}.`
          : `Queued “${emailTarget.title || emailTarget.agreementNumber}” for ${delivery?.to || emailTarget.partyEmail}.`
      );
      setEmailTarget(null);
    } catch (e) {
      setError(e.message || 'Could not email document');
    } finally {
      setEmailBusy(false);
    }
  };

  const handleConfirmWhatsApp = async () => {
    setWhatsappBusy(true);
    setError('');
    setEmailMsg('');
    try {
      const res = await api(`/agreements/${whatsappTarget._id}/whatsapp`, { method: 'POST', body: {} });
      setEmailMsg(`Sent “${whatsappTarget.title || whatsappTarget.agreementNumber}” on WhatsApp to ${res?.data?.whatsappDelivery?.to || whatsappTarget.partyMobile}.`);
    } catch (e) {
      setError(e.message || 'Could not send on WhatsApp');
    } finally {
      setWhatsappBusy(false);
      setWhatsappTarget(null);
    }
  };

  const handleConfirmStatus = async () => {
    if (!statusTarget || !canWriteDocuments) return;
    const { doc, step } = statusTarget;
    setStatusBusy(true);
    setError('');
    setEmailMsg('');
    try {
      await api(`/agreements/${doc._id}/${step}`, { method: 'POST', body: {} });
      setEmailMsg(`“${doc.title || doc.agreementNumber}” is now ${step === 'activate' ? 'active' : 'terminated'}.`);
      loadStats();
      load();
    } catch (e) {
      setError(e.message || `Could not ${step} document`);
    } finally {
      setStatusTarget(null);
      setStatusBusy(false);
    }
  };

  const showRowActions = canWriteDocuments || canDeleteDocuments;

  return (
    <PageShell
      className="document-one-page"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.DOCUMENT_HUB }]}
      title={MODULE.DOCUMENT_HUB}
      actions={
        <>
          <Button
            variant="secondary"
            loading={exportBusy}
            onClick={downloadMaster}
          >
            {exportBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
          </Button>
          {can('agreements:write') ? (
            <Button variant="primary" onClick={() => navigate('/document-one/new')}>
              <Plus size={16} aria-hidden="true" />
              New document
            </Button>
          ) : null}
        </>
      }
      kpis={pipeline.map((p) => ({
        key: p.key,
        label: p.label,
        value: p.value,
        active: status === p.key,
        onClick: () => setFilter(status === p.key ? '' : p.key),
      }))}
    >
      {error && <p className="error">{error}</p>}
      <HeldEmailNotice email={heldEmail} />
      {emailMsg ? <p className="ok-text">{emailMsg}</p> : null}

      <MasterFilterShell
        actions={
          <>
            <Button variant="secondary" size="compact" onClick={load}>
              Refresh
            </Button>
            {status ? (
              <Button variant="ghost" size="compact" onClick={() => setFilter('')}>
                Clear filter
              </Button>
            ) : null}
          </>
        }
      >
        <MasterSearchField
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()}
          placeholder="Search title, party, document #"
          aria-label="Search documents"
        />
        <AdaptiveSelect
          className="filter-select"
          value={status}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">{FILTER.ALL_STATUSES}</option>
          <option value="DRAFT">Drafts</option>
          <option value="SENT,PARTIALLY_SIGNED">Pending signature</option>
          <option value="TERMINATED">Terminated</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
          <option value="DECLINED">Declined</option>
        </AdaptiveSelect>
      </MasterFilterShell>

      <DataTable
        label="Documents"
        columns={DOCUMENT_COLUMNS}
        rows={rows}
        loading={listLoading}
        rowName={(a) => a.title || a.agreementNumber || 'document'}
        onRowClick={(a) => navigate(`/document-one/${a._id}`)}
        actions={
          showRowActions
            ? (a) => [
                canWriteDocuments && a.partyEmail && { label: 'Email', icon: Mail, onClick: () => setEmailTarget(a) },
                canWriteDocuments && a.partyMobile && ['SENT', 'PARTIALLY_SIGNED'].includes(a.status)
                  && { label: 'WhatsApp', icon: MessageCircle, onClick: () => setWhatsappTarget(a) },
                canDeleteDocuments && { label: 'Delete', icon: Trash2, danger: true, onClick: () => requestDeleteDocument(a) },
                canWriteDocuments && statusAction(a, (doc, step) => setStatusTarget({ doc, step })),
              ]
            : undefined
        }
        empty={{
          title: filteredEmpty ? 'No matching documents' : 'No documents yet',
          description: filteredEmpty
            ? 'Try another pipeline tab or clear the filter.'
            : 'Create a document from a template and send it for signature or acknowledgement.',
          action: filteredEmpty ? (
            <Button variant="secondary" onClick={() => setFilter('')}>
              Clear filter
            </Button>
          ) : (
            can('agreements:write') && <Button onClick={() => navigate('/document-one/new')}><Plus size={16} aria-hidden="true" /> New document</Button>
          ),
        }}
        pagination={{
          page: listMeta.page || page,
          limit,
          total: listMeta.total || 0,
          pages: listMeta.pages || 0,
          onPageChange: setPage,
          onLimitChange: (n) => {
            setLimit(n);
            setPage(1);
          },
        }}
      />

      <ConfirmDialog
        open={Boolean(emailTarget)}
        title="Email this document?"
        message={
          emailTarget
            ? `Send “${emailTarget.title || emailTarget.agreementNumber || 'this document'}” to ${emailTarget.partyEmail} using Email Centre SMTP.`
            : ''
        }
        confirmLabel={emailBusy ? 'Sending…' : 'Send email'}
        loading={emailBusy}
        onConfirm={handleConfirmEmailDocument}
        onCancel={() => {
          if (!emailBusy) setEmailTarget(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(whatsappTarget)}
        title="Send on WhatsApp?"
        message={whatsappTarget ? `Send the link to “${whatsappTarget.title || whatsappTarget.agreementNumber}” to ${whatsappTarget.partyName} on ${whatsappTarget.partyMobile}.` : ''}
        confirmLabel="Send"
        confirmVariant="primary"
        loading={whatsappBusy}
        onConfirm={handleConfirmWhatsApp}
        onCancel={() => setWhatsappTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.step === 'terminate' ? 'Terminate this document?' : 'Activate this document?'}
        message={
          statusTarget
            ? statusTarget.step === 'terminate'
              ? `“${statusTarget.doc.title || statusTarget.doc.agreementNumber || 'This document'}” will end and its linked assets will be released. It cannot be activated again from here.`
              : `“${statusTarget.doc.title || statusTarget.doc.agreementNumber || 'This document'}” will become active for its linked assets.`
            : ''
        }
        confirmLabel={statusTarget?.step === 'terminate' ? 'Terminate' : 'Activate'}
        confirmVariant={statusTarget?.step === 'terminate' ? 'danger' : 'primary'}
        loading={statusBusy}
        onConfirm={handleConfirmStatus}
        onCancel={() => {
          if (!statusBusy) setStatusTarget(null);
        }}
      />
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete document?"
        message={
          deleteTarget
            ? `Remove “${deleteTarget.title || deleteTarget.agreementNumber || 'this document'}” from Document One? This cannot be undone from the list.`
            : ''
        }
        confirmLabel="Delete document"
        cancelLabel="Cancel"
        confirmVariant="danger"
        loading={deleteBusy}
        onConfirm={handleConfirmDeleteDocument}
        onCancel={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
      />
    </PageShell>
  );
}
