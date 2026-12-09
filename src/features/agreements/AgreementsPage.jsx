import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Trash2 } from 'lucide-react';
import { api, downloadExcel } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { MODULE, FILTER, ACTION } from '../../shared/labels.js';
import { formatDateTime } from '../../shared/dateFormat.js';
import PageShell, { EmptyState } from '../../components/ui/PageShell.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import PaginationBar from '../../components/ui/PaginationBar.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { displayAgreementDocumentName } from './documentFileName.js';
import { AGREEMENT_STATUS_META as STATUS_META } from './agreementsMeta.js';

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
  const [emailMsg, setEmailMsg] = useState('');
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

  const requestDeleteDocument = (agreement, event) => {
    event?.stopPropagation?.();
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
      setEmailMsg(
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

      <div className="card card--flush table-wrap esign-table">
        <table>
          <thead>
            <tr>
              <th>Document</th>
              <th>Type</th>
              <th>Counterparty</th>
              <th>Signers</th>
              <th>Status</th>
              <th>Updated</th>
              {showRowActions ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {listLoading && !rows.length ? (
              Array.from({ length: 5 }).map((_, r) => (
                <tr key={`skeleton-${r}`}>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="80%" height="16px" /><Skeleton width="50%" height="12px" style={{ marginTop: '4px' }} /></td>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="70%" height="14px" /></td>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="65%" height="14px" /><Skeleton width="45%" height="12px" style={{ marginTop: '4px' }} /></td>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="40px" height="14px" /></td>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="70px" height="22px" borderRadius="999px" /></td>
                  <td style={{ padding: '12px 14px' }}><Skeleton width="90px" height="14px" /></td>
                  {showRowActions ? (
                    <td style={{ padding: '12px 14px' }}><Skeleton width="64px" height="28px" /></td>
                  ) : null}
                </tr>
              ))
            ) : (
              rows.map((a) => {
              const meta = STATUS_META[a.status] || { label: a.status, tone: 'neutral' };
              const done = (a.signers || []).filter(
                (s) => s.status === 'SIGNED' || s.status === 'ACKNOWLEDGED'
              ).length;
              const total = (a.signers || []).length;
              return (
                <tr key={a._id} className="esign-row" onClick={() => navigate(`/document-one/${a._id}`)}>
                  <td>
                    <div className="esign-doc-title">
                      {displayAgreementDocumentName(a.title, 'Untitled')}
                    </div>
                    <div className="esign-doc-meta">{a.agreementNumber}</div>
                  </td>
                  <td>{a.type === 'TEMPORARY_OWNERSHIP' ? 'Temporary ownership' : 'Lease'}</td>
                  <td>
                    <div>{a.partyName}</div>
                    <div className="esign-party-meta">{a.partyEmail || '-'}</div>
                  </td>
                  <td>{total ? `${done}/${total}` : '-'}</td>
                  <td>
                    <span className={`badge tone-${meta.tone}`}>{meta.label}</span>
                  </td>
                  <td className="muted">{a.updatedAt ? formatDateTime(a.updatedAt) : '-'}</td>
                  {showRowActions ? (
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="esign-row-actions">
                        {canWriteDocuments && a.partyEmail ? (
                          <button
                            type="button"
                            className="esign-icon-btn"
                            title={`Email ${a.title || a.agreementNumber || 'document'}`}
                            aria-label={`Email ${a.title || a.agreementNumber || 'document'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEmailTarget(a);
                            }}
                          >
                            <Mail size={16} strokeWidth={2.25} aria-hidden="true" />
                          </button>
                        ) : null}
                        {canDeleteDocuments ? (
                          <button
                            type="button"
                            className="esign-icon-btn esign-icon-btn--danger"
                            title={`Delete ${a.title || a.agreementNumber || 'document'}`}
                            aria-label={`Delete ${a.title || a.agreementNumber || 'document'}`}
                            onClick={(e) => requestDeleteDocument(a, e)}
                          >
                            <Trash2 size={16} strokeWidth={2.25} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
              })
            )}
          </tbody>
        </table>
        <PaginationBar
          page={listMeta.page || page}
          limit={limit}
          total={listMeta.total || 0}
          pages={listMeta.pages || 0}
          loading={listLoading}
          onPageChange={setPage}
          onLimitChange={(n) => {
            setLimit(n);
            setPage(1);
          }}
        />
        {!rows.length && (
          <EmptyState
            variant="inline"
            title={filteredEmpty ? 'No matching documents' : 'No documents yet'}
            description={
              filteredEmpty
                ? 'Try another pipeline tab or clear the filter.'
                : 'Create a document from a template and send it for signature or acknowledgement.'
            }
            action={
              filteredEmpty ? (
                <button className="btn secondary" type="button" onClick={() => setFilter('')}>
                  Clear filter
                </button>
              ) : (
                can('agreements:write') && (
                  <button className="btn" type="button" onClick={() => navigate('/document-one/new')}>
                    New document
                  </button>
                )
              )
            }
          />
        )}
      </div>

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
