import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, Copy, Hash, IndianRupee, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import useFocusTrap from '../../components/ui/useFocusTrap.js';
import { Link, useNavigate } from 'react-router-dom';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import DataTable, { CellText } from '../../components/ui/DataTable.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import DeleteConfirmDialog from '../../components/ui/DeleteConfirmDialog.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { api } from '../../shared/api.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { formatDate } from '../../shared/dateFormat.js';
import { useAuth } from '../../shared/auth.jsx';
import { FILTER } from '../../shared/labels.js';
import { COMMERCIAL_DOC_TYPES, docTypeLabel } from './commercialDocumentConfig.js';
import { fetchCommercialOrgList, loadOrgListCache } from './commercialOrgMaster.js';
import {
  buildEditPath,
  correctCommercialDocumentNumber,
  deleteCommercialDocument,
  duplicateCommercialDocument,
  printServerPdf,
  recordCommercialPayment,
  updateCommercialLifecycleStatus,
} from './builder/builderPersistence.js';
import CommercialDocumentHtmlPreviewModal, {
  runWithCommercialHtmlPreview,
} from './CommercialDocumentHtmlPreview.jsx';
import { printDocumentPreview } from './builder/exportInvoicePdf.js';
import CorrectDocumentNumberModal from './builder/CorrectDocumentNumberModal.jsx';
import {
  APPLICABLE_TDS_RATES,
  COMMERCIAL_STAGE_FILTERS,
  commercialStatusFilterOptions,
  displayCommercialStage,
  expectedReceivedAfterTds,
  isAutoPaymentStatusType,
  isIssuedStage,
  isManualLifecycleStatusType,
  normalizeCommercialStage,
  normalizeTdsRate,
  paymentStatusPillClass,
  resolveCommercialDisplayStatus,
  COMMERCIAL_STATUS_BY_TYPE,
  taxableValueFromDocument,
  tdsAmountFromTaxableValue,
} from './commercialPaymentStatus.js';
import {
  readStoredSavedDocumentFilters,
  subscribeSavedDocumentFilters,
  writeStoredSavedDocumentFilters,
} from './financeDocumentsFilterStorage.js';

function formatMoney(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '—';
  return num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function displayPaidReceived(row) {
  const num = Number(row?.paidAmount);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return `₹ ${formatMoney(num)}`;
}

/** Official number after approval, or an admin-reserved number on Draft/Submitted. */
function displayDocumentNumber(row) {
  return row?.documentNumber || '—';
}

function displayProjectServicePeriod(row) {
  const value = String(row?.servicePeriod || row?.projectName || '').trim();
  return value || '—';
}

function canRecordPayment(row) {
  return isIssuedStage(row?.status) && isAutoPaymentStatusType(row?.documentType);
}

function canEditLifecycleStatus(row) {
  return isIssuedStage(row?.status) && isManualLifecycleStatusType(row?.documentType);
}

export default function FinanceDocumentsList({ embedded = false, showCreateLink = true }) {
  const navigate = useNavigate();
  const { can, isAdmin, canDelete } = useAuth();
  const admin = Boolean(isAdmin?.());
  const canDeleteDocs = Boolean(canDelete?.());
  const canWrite = can('finance:write') || can('*');

  const [rows, setRows] = useState([]);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [savedFilters] = useState(readStoredSavedDocumentFilters);
  const [page, setPage] = useState(savedFilters.page);
  const [limit, setLimit] = useState(savedFilters.limit);
  const [q, setQ] = useState(savedFilters.q);
  const debouncedQ = useDebouncedValue(q, 300);
  const [orgList, setOrgList] = useState(() => loadOrgListCache());
  const [orgProfileId, setOrgProfileId] = useState(savedFilters.orgProfileId);
  const [status, setStatus] = useState(savedFilters.status);
  const [paymentStatus, setPaymentStatus] = useState(savedFilters.paymentStatus);
  const [documentType, setDocumentType] = useState(savedFilters.documentType);
  const [dateFrom, setDateFrom] = useState(savedFilters.dateFrom);
  const [dateTo, setDateTo] = useState(savedFilters.dateTo);
  const skipDatePageReset = useRef(true);
  const [error, setError] = useState('');
  const [listLoading, setListLoading] = useState(false);
  const [deleteBusyId, setDeleteBusyId] = useState('');
  const [deleteConfirmDoc, setDeleteConfirmDoc] = useState(null);
  const [duplicateBusyId, setDuplicateBusyId] = useState('');
  const [statusBusyId, setStatusBusyId] = useState('');
  const [viewBusyId, setViewBusyId] = useState('');
  const [printBusyId, setPrintBusyId] = useState('');
  const [htmlPreviewRow, setHtmlPreviewRow] = useState(null);

  const [payRow, setPayRow] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payTdsRate, setPayTdsRate] = useState(0);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [payMsg, setPayMsg] = useState('');

  const [statusRow, setStatusRow] = useState(null);
  const [statusValue, setStatusValue] = useState('');
  const payPanelRef = useRef(null);
  const statusPanelRef = useRef(null);
  useFocusTrap(payPanelRef, Boolean(payRow));
  useFocusTrap(statusPanelRef, Boolean(statusRow));
  const [statusError, setStatusError] = useState('');

  const [correctRow, setCorrectRow] = useState(null);
  const [correctError, setCorrectError] = useState('');
  const [correctBusy, setCorrectBusy] = useState(false);

  const load = useCallback(async () => {
    setListLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      if (orgProfileId) params.set('orgProfileId', orgProfileId);
      if (status) params.set('status', status);
      if (paymentStatus) params.set('paymentStatus', paymentStatus);
      if (documentType) params.set('documentType', documentType);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await api(`/finance/commercial-documents?${params}`);
      setRows(res.data || []);
      setListMeta(res.meta || { page, limit, total: 0, pages: 0 });
    } catch (e) {
      setError(e.message);
      setRows([]);
    } finally {
      setListLoading(false);
    }
  }, [page, limit, debouncedQ, orgProfileId, status, paymentStatus, documentType, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    writeStoredSavedDocumentFilters({
      q,
      orgProfileId,
      documentType,
      status,
      paymentStatus,
      dateFrom,
      dateTo,
      page,
      limit,
    });
  }, [q, orgProfileId, documentType, status, paymentStatus, dateFrom, dateTo, page, limit]);

  useEffect(() => {
    return subscribeSavedDocumentFilters((next) => {
      setDateFrom(next.dateFrom);
      setDateTo(next.dateTo);
    });
  }, []);

  useEffect(() => {
    if (skipDatePageReset.current) {
      skipDatePageReset.current = false;
      return;
    }
    setPage(1);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    let cancelled = false;
    fetchCommercialOrgList()
      .then((list) => {
        if (!cancelled) setOrgList(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function openPayment(row) {
    setPayError('');
    setPayMsg('');
    setPayRow(row);
    const rate = normalizeTdsRate(row.tdsRate);
    setPayTdsRate(rate);
    const tdsAmount = tdsAmountFromTaxableValue(taxableValueFromDocument(row), rate);
    const expected = expectedReceivedAfterTds(row.grandTotal, tdsAmount);
    const existing = Number(row.paidAmount);
    setPayAmount(
      Number.isFinite(existing) && existing > 0
        ? String(existing)
        : expected > 0
          ? String(expected)
          : '',
    );
  }

  function closePayment() {
    if (payBusy) return;
    setPayRow(null);
    setPayAmount('');
    setPayTdsRate(0);
    setPayError('');
  }

  function changePayTdsRate(nextRate) {
    const rate = normalizeTdsRate(nextRate);
    setPayTdsRate(rate);
    if (!payRow) return;
    const tdsAmount = tdsAmountFromTaxableValue(taxableValueFromDocument(payRow), rate);
    const expected = expectedReceivedAfterTds(payRow.grandTotal, tdsAmount);
    setPayAmount(expected > 0 ? String(expected) : '');
  }

  async function submitPayment() {
    if (!payRow) return;
    setPayBusy(true);
    setPayError('');
    setPayMsg('');
    try {
      const updated = await recordCommercialPayment(payRow._id, payAmount, payTdsRate);
      const display = resolveCommercialDisplayStatus(updated);
      setPayMsg(
        display === 'Paid'
          ? 'Marked Paid.'
          : display === 'Partially Paid'
            ? 'Marked Partially Paid.'
            : 'Payment saved.',
      );
      setPayRow(null);
      setPayAmount('');
      setPayTdsRate(0);
      await load();
    } catch (e) {
      setPayError(e.message || 'Failed to record payment');
    } finally {
      setPayBusy(false);
    }
  }

  function handleDelete(row) {
    if (!canDeleteDocs || !row?._id) return;
    setDeleteConfirmDoc(row);
  }

  async function handleConfirmDeleteDoc(deletionReason) {
    if (!deleteConfirmDoc || !canDeleteDocs) return;
    const row = deleteConfirmDoc;
    setDeleteBusyId(row._id);
    setError('');
    try {
      await deleteCommercialDocument(row._id, deletionReason);
      setPayMsg('Document deleted.');
      setDeleteConfirmDoc(null);
      await load();
    } catch (e) {
      setError(e.message || 'Failed to delete document');
    } finally {
      setDeleteBusyId('');
    }
  }

  async function handleDuplicate(row) {
    if (!canWrite || !row?._id) return;
    setDuplicateBusyId(row._id);
    setError('');
    setPayMsg('');
    try {
      const created = await duplicateCommercialDocument(row._id);
      setPayMsg('Document duplicated as a new draft.');
      await load();
      navigate(buildEditPath(created.documentType || row.documentType, created._id));
    } catch (e) {
      setError(e.message || 'Failed to duplicate document');
    } finally {
      setDuplicateBusyId('');
    }
  }

  function closeHtmlPreview() {
    setHtmlPreviewRow(null);
    setViewBusyId('');
  }

  function handleViewDocument(row) {
    if (!row?._id || !row?.documentType) return;
    // Uploaded files keep the server/file PDF path; generated docs use the builder HTML canvas.
    if (String(row.source || '').toLowerCase() === 'uploaded') {
      setViewBusyId(row._id);
      setError('');
      import('./builder/builderPersistence.js')
        .then(({ createServerPdfObjectUrl }) =>
          createServerPdfObjectUrl(row.documentType, row._id, { download: false }),
        )
        .then(({ url }) => {
          window.open(url, '_blank', 'noopener,noreferrer');
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        })
        .catch((e) => setError(e.message || 'Unable to open document'))
        .finally(() => setViewBusyId(''));
      return;
    }
    setError('');
    setHtmlPreviewRow(row);
  }

  async function handlePrintDocument(row) {
    if (!row?._id || !row?.documentType) return;
    setPrintBusyId(row._id);
    setError('');
    try {
      if (String(row.source || '').toLowerCase() === 'uploaded') {
        await printServerPdf(row.documentType, row._id);
      } else {
        const title = String(row.documentNumber || docTypeLabel(row.documentType) || 'Document');
        await runWithCommercialHtmlPreview(row.documentType, row._id, async (el, meta) => {
          await printDocumentPreview(el, { title, orientation: meta.orientation });
        });
      }
    } catch (e) {
      setError(e.message || 'Unable to print document');
    } finally {
      setPrintBusyId('');
    }
  }

  function openStatusUpdate(row) {
    if (!canEditLifecycleStatus(row)) return;
    setStatusError('');
    setPayMsg('');
    setStatusRow(row);
    setStatusValue(resolveCommercialDisplayStatus(row) || '');
  }

  function closeStatusUpdate() {
    if (statusBusyId) return;
    setStatusRow(null);
    setStatusValue('');
    setStatusError('');
  }

  async function submitStatusUpdate() {
    if (!statusRow || !statusValue) return;
    setStatusBusyId(statusRow._id);
    setStatusError('');
    setPayMsg('');
    try {
      await updateCommercialLifecycleStatus(statusRow._id, statusValue);
      setPayMsg('Status updated.');
      setStatusRow(null);
      setStatusValue('');
      await load();
    } catch (e) {
      setStatusError(e.message || 'Failed to update status');
    } finally {
      setStatusBusyId('');
    }
  }

  const payInvoiceAmount = payRow ? Number(payRow.grandTotal) : null;
  const payTaxableValue = payRow ? taxableValueFromDocument(payRow) : 0;
  const payTdsAmount = payRow ? tdsAmountFromTaxableValue(payTaxableValue, payTdsRate) : 0;
  const payDisplayStatus = payRow ? resolveCommercialDisplayStatus(payRow) : '';
  const statusFilterOptions = commercialStatusFilterOptions(documentType);
  const statusModalOptions = statusRow
    ? COMMERCIAL_STATUS_BY_TYPE[statusRow.documentType]?.options || []
    : [];

  const columns = [
    {
      key: 'number',
      label: 'Number',
      width: '14%',
      render: (row) => {
        const number = displayDocumentNumber(row);
        if (!row._id || !row.documentType) return <CellText strong>{number}</CellText>;
        return (
          <button
            type="button"
            className="finance-docs-number-link"
            onClick={() => handleViewDocument(row)}
            disabled={viewBusyId === row._id}
            title={`View ${number}`}
            aria-label={`View document ${number}`}
          >
            {viewBusyId === row._id ? 'Opening…' : number}
          </button>
        );
      },
    },
    { key: 'type', label: 'Type', width: '8%', render: (row) => <CellText>{docTypeLabel(row.documentType)}</CellText> },
    { key: 'recipient', label: 'Recipient', width: '14%', render: (row) => <CellText>{row.recipientName || '—'}</CellText> },
    { key: 'reference', label: 'Reference', render: (row) => <CellText>{displayProjectServicePeriod(row)}</CellText> },
    { key: 'date', label: 'Date', width: '8%', render: (row) => formatDate(row.documentDate) },
    { key: 'amount', label: 'Amount', width: '10%', align: 'right', render: (row) => `₹ ${formatMoney(row.grandTotal)}` },
    { key: 'received', label: 'Received', width: '8%', align: 'right', render: displayPaidReceived },
    {
      key: 'stage',
      label: 'Stage',
      width: '8%',
      render: (row) => (
        <span className={`status-pill status-pill--${normalizeCommercialStage(row.status).toLowerCase()}`}>
          {displayCommercialStage(row.status)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      width: '13%',
      render: (row) => {
        const value = resolveCommercialDisplayStatus(row);
        return value ? <span className={paymentStatusPillClass(value)}>{value}</span> : '—';
      },
    },
  ];

  const rowActions = (row) => {
    const canPrint = Boolean(row._id && row.documentType);
    const canCorrect = admin && (isIssuedStage(row.status) || normalizeCommercialStage(row.status) === 'Cancelled');
    const disabled = [deleteBusyId, duplicateBusyId, statusBusyId, viewBusyId, printBusyId].includes(row._id);
    return [
      { label: 'Edit Document', icon: Pencil, onClick: () => navigate(buildEditPath(row.documentType, row._id)) },
      canPrint && { label: 'Print Document', icon: Printer, onClick: () => handlePrintDocument(row) },
      canWrite && { label: 'Create Duplicate', icon: Copy, onClick: () => handleDuplicate(row) },
      canWrite && canRecordPayment(row) && { label: 'Update Payment', icon: IndianRupee, onClick: () => openPayment(row) },
      canWrite && canEditLifecycleStatus(row) && { label: 'Update Status', icon: CircleCheck, onClick: () => openStatusUpdate(row) },
      canCorrect && {
        label: 'Correct number',
        icon: Hash,
        onClick: () => {
          setCorrectError('');
          setCorrectRow(row);
        },
      },
      canDeleteDocs && { label: 'Delete', icon: Trash2, danger: true, onClick: () => handleDelete(row) },
    ].map((item) => item && { ...item, disabled });
  };

  const content = (
    <>
      <div className={`finance-docs-head${embedded ? ' finance-docs-head--embedded' : ''}`}>
        <h3 className="finance-docs-title">Saved documents</h3>
        {showCreateLink && canWrite ? (
          <Link to="/finance-one/billing" className="btn secondary btn-compact">
            <Plus size={16} aria-hidden="true" />
            New document
          </Link>
        ) : null}
      </div>

      <MasterFilterShell>
        <MasterSearchField
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Search recipient, number, project…"
          aria-label="Search documents"
        />
        <AdaptiveSelect
          value={orgProfileId}
          onChange={(e) => {
            setOrgProfileId(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by organisation"
          className="finance-org-filter"
        >
          <option value="">{FILTER.ALL_ORGANISATIONS}</option>
          {orgList.map((org) => {
            const id = String(org._id || org.id || '');
            if (!id) return null;
            return (
              <option key={id} value={id}>
                {org.name || org.legalName || id}
                {org.isDefault ? ' (default)' : ''}
              </option>
            );
          })}
        </AdaptiveSelect>
        <AdaptiveSelect
          value={documentType}
          onChange={(e) => {
            setDocumentType(e.target.value);
            setPaymentStatus('');
            setPage(1);
          }}
          aria-label="Filter by type"
        >
          <option value="">{FILTER.ALL_TYPES}</option>
          {COMMERCIAL_DOC_TYPES.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </AdaptiveSelect>
        <AdaptiveSelect
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by stage"
        >
          <option value="">All stages</option>
          {COMMERCIAL_STAGE_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </AdaptiveSelect>
        <AdaptiveSelect
          value={paymentStatus}
          onChange={(e) => {
            setPaymentStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {statusFilterOptions.map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
        </AdaptiveSelect>
      </MasterFilterShell>

      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
      {payMsg ? <FeedbackBanner variant="success">{payMsg}</FeedbackBanner> : null}

      <DataTable
        label="Saved documents"
        embedded
        minWidth={1200}
        columns={columns}
        rows={rows}
        actions={rowActions}
        rowName={displayDocumentNumber}
        loading={listLoading}
        empty={{
          title: orgProfileId ? 'No saved documents for this organisation.' : 'No saved documents yet.',
          description: !orgProfileId && showCreateLink && canWrite
            ? 'Open Billing Center to create a new document.'
            : undefined,
        }}
        pagination={{
          page: listMeta.page,
          pages: listMeta.pages,
          total: listMeta.total,
          limit,
          onPageChange: setPage,
          onLimitChange: (n) => {
            setLimit(n);
            setPage(1);
          },
        }}
      />

      {payRow ? (
        <div className="modal-overlay" role="presentation" onClick={closePayment}>
          <div
            ref={payPanelRef}
            tabIndex={-1}
            className="modal-card finance-payment-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Record payment"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="modal-title">Record payment</h3>
            <p className="muted finance-payment-modal-meta">
              {docTypeLabel(payRow.documentType)} · {displayDocumentNumber(payRow)}
            </p>
            {payDisplayStatus ? (
              <p className="finance-payment-modal-status">
                <span className={paymentStatusPillClass(payDisplayStatus)}>{payDisplayStatus}</span>
              </p>
            ) : null}
            <div className="finance-payment-modal-grid">
              <div className="field">
                <label>Amount</label>
                <input
                  readOnly
                  value={
                    payInvoiceAmount == null || !Number.isFinite(payInvoiceAmount)
                      ? '—'
                      : `₹ ${formatMoney(payInvoiceAmount)}`
                  }
                />
              </div>
              <div className="field">
                <label>Applicable TDS</label>
                <AdaptiveSelect
                  value={String(payTdsRate)}
                  onChange={(e) => changePayTdsRate(e.target.value)}
                  aria-label="Applicable TDS"
                  disabled={payBusy}
                >
                  {APPLICABLE_TDS_RATES.map((rate) => (
                    <option key={rate} value={String(rate)}>
                      {rate}%
                    </option>
                  ))}
                </AdaptiveSelect>
              </div>
              <div className="field">
                <label>TDS Amount</label>
                <input readOnly value={`₹ ${formatMoney(payTdsAmount)}`} />
              </div>
              <div className="field">
                <label>Payment amount *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  autoFocus
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  disabled={payBusy}
                />
              </div>
            </div>
            <p className="finance-payment-modal-note">
              TDS is {payTdsRate}% of Taxable Value
              {payTaxableValue > 0 ? ` (₹ ${formatMoney(payTaxableValue)})` : ''}. Amount − TDS →
              Paid.
            </p>
            {payError ? <FeedbackBanner variant="error">{payError}</FeedbackBanner> : null}
            <div className="modal-actions">
              <button type="button" className="btn secondary" disabled={payBusy} onClick={closePayment}>
                Cancel
              </button>
              <button type="button" className="btn primary" disabled={payBusy} onClick={submitPayment}>
                {payBusy ? 'Saving…' : 'Save payment'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {statusRow ? (
        <div className="modal-overlay" role="presentation" onClick={closeStatusUpdate}>
          <div
            ref={statusPanelRef}
            tabIndex={-1}
            className="modal-card finance-payment-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Update status"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="modal-title">Update Status</h3>
            <p className="muted finance-payment-modal-meta">
              {docTypeLabel(statusRow.documentType)} · {displayDocumentNumber(statusRow)}
            </p>
            <div className="field">
              <label>Status *</label>
              <AdaptiveSelect
                value={statusValue}
                onChange={(e) => setStatusValue(e.target.value)}
                aria-label="Document status"
                disabled={Boolean(statusBusyId)}
              >
                {statusModalOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </AdaptiveSelect>
              <p className="field-hint muted">
                Status is independent of Stage. Changing Status will not change Stage.
              </p>
            </div>
            {statusError ? <FeedbackBanner variant="error">{statusError}</FeedbackBanner> : null}
            <div className="modal-actions">
              <button
                type="button"
                className="btn secondary"
                disabled={Boolean(statusBusyId)}
                onClick={closeStatusUpdate}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={Boolean(statusBusyId) || !statusValue}
                onClick={submitStatusUpdate}
              >
                {statusBusyId ? 'Saving…' : 'Save status'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <CorrectDocumentNumberModal
        open={Boolean(correctRow)}
        row={correctRow}
        documentCode={correctRow?.orgSnapshot?.documentCode}
        busy={correctBusy}
        error={correctError}
        onClose={() => {
          if (correctBusy) return;
          setCorrectRow(null);
          setCorrectError('');
        }}
        onSubmit={async ({ documentNumber, remark }) => {
          if (!correctRow?._id) return;
          setCorrectBusy(true);
          setCorrectError('');
          try {
            await correctCommercialDocumentNumber(correctRow._id, { documentNumber, remark });
            setPayMsg(`Document number updated to ${documentNumber}.`);
            setCorrectRow(null);
            await load();
          } catch (e) {
            setCorrectError(e.message || 'Could not correct document number');
          } finally {
            setCorrectBusy(false);
          }
        }}
      />

      <CommercialDocumentHtmlPreviewModal
        open={Boolean(htmlPreviewRow)}
        row={htmlPreviewRow}
        onClose={closeHtmlPreview}
        onError={(message) => setError(message || 'Unable to open document')}
      />

      <DeleteConfirmDialog
        open={Boolean(deleteConfirmDoc)}
        title="Delete document?"
        message={
          deleteConfirmDoc
            ? `Delete “${displayDocumentNumber(deleteConfirmDoc) || 'this document'}”? This cannot be undone from the list.`
            : ''
        }
        confirmLabel={deleteBusyId ? 'Deleting…' : 'Delete'}
        confirmVariant="danger"
        loading={Boolean(deleteBusyId)}
        onConfirm={handleConfirmDeleteDoc}
        onCancel={() => {
          if (!deleteBusyId) setDeleteConfirmDoc(null);
        }}
      />
    </>
  );

  if (embedded) {
    return <div className="finance-docs-embedded">{content}</div>;
  }

  return <section className="card">{content}</section>;
}
