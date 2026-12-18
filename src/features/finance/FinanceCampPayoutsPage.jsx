import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { Link } from 'react-router-dom';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { openUploadView } from '../../shared/uploadViewUrl.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { formatDate, todayIso, toApiDateValue } from '../../shared/dateFormat.js';
import { MODULE, ACTION, FILTER, NAV } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import PayeePaidTotal from './PayeePaidTotal.jsx';
import { payoutColumnsFor } from './payoutColumns.js';
import './finance-commercial.css';
import {
  PAYOUT_PIVOT_DIMENSIONS,
  buildPayoutPivotGroups,
  formatInr,
} from './campPayoutPivot.js';
import { canReturnCampFromPayoutQueue } from './campPayoutReturnAccess.js';
import {
  PAYOUT_SETTLEMENT_LABELS,
  derivePayoutSettlementStatus,
  payoutSettlementLabel,
  settlementRequiresPaymentProof,
  toMoney,
} from './campPayoutSettlement.js';

const PAYOUT_STATUS_FILTERS = [
  { value: 'paid', label: PAYOUT_SETTLEMENT_LABELS.paid },
  { value: 'under_review', label: PAYOUT_SETTLEMENT_LABELS.under_review },
  { value: 'not_paid', label: PAYOUT_SETTLEMENT_LABELS.not_paid },
];

const PAYOUT_TYPE_FILTERS = [
  { value: 'camp', label: 'Camp' },
  { value: 'vendor_bill', label: 'Vendor Bill' },
  { value: 'reimbursement', label: 'Reimbursement' },
];

function typeOf(row) {
  return row?.payoutType || 'camp';
}

/** Camps can be paid together; bills and reimbursements are paid one at a time. */
function isCamp(row) {
  return typeOf(row) === 'camp';
}

function emptyDraft() {
  return {
    paidAmount: '',
    transactionId: '',
    paymentRemark: '',
    paymentDate: todayIso(),
  };
}

function rowId(row) {
  return String(row?._id || '');
}

export default function FinanceCampPayoutsPage() {
  const { can, user } = useAuth();
  const canWrite = can('finance:write') || can('*');
  const canReturn = canReturnCampFromPayoutQueue(user);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [truncatedAt, setTruncatedAt] = useState(0);
  const [groupBy, setGroupBy] = useState('');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [focusId, setFocusId] = useState('');
  const [draft, setDraft] = useState(emptyDraft());
  const [busy, setBusy] = useState(false);
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnConfirmOpen, setReturnConfirmOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [savedCount, setSavedCount] = useState(0);
  const [pastPaymentsPending, setPastPaymentsPending] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [rowExportBusy, setRowExportBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('type', typeFilter);
      const { data, meta } = await api(`/finance/payout-queue?${params}`);
      setRows(Array.isArray(data) ? data : []);
      setTruncatedAt(meta?.truncated ? meta.limit : 0);
    } catch (err) {
      setError(err.message || 'Could not load the payout queue');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, statusFilter, typeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let active = true;
    api('/finance/payment-ledger/pending?recent=1')
      .then(({ data }) => active && setPastPaymentsPending(data?.payments > 0))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setCollapsed(new Set());
  }, [groupBy]);

  const pivot = useMemo(
    () => buildPayoutPivotGroups(rows, groupBy),
    [rows, groupBy],
  );

  const selectedRows = useMemo(
    () => rows.filter((row) => selectedIds.has(rowId(row))),
    [rows, selectedIds],
  );

  const focusRow = useMemo(
    () => rows.find((row) => rowId(row) === String(focusId)) || null,
    [rows, focusId],
  );

  const payTargetRows = useMemo(
    () => selectedRows.length ? selectedRows : (focusRow ? [focusRow] : []),
    [selectedRows, focusRow],
  );
  const payMode = selectedRows.length > 1 ? 'bulk' : 'single';
  const target = payTargetRows[0] || null;
  const targetType = payMode === 'bulk' ? 'camp' : typeOf(target);
  const targetPaid = payMode === 'single' && target?.financePaymentStatus === 'paid';
  // Camps keep their existing edit rule; other types follow what the server allows this user.
  const canEdit = targetType === 'camp' ? canWrite : Boolean(target?.canPay);
  const columns = useMemo(() => payoutColumnsFor(rows, typeFilter), [rows, typeFilter]);
  const returnableRows = useMemo(
    () => payTargetRows.filter((row) => isCamp(row) && String(row.financePaymentStatus || '') !== 'paid'),
    [payTargetRows],
  );

  useEffect(() => {
    if (!payTargetRows.length) {
      setDraft(emptyDraft());
      return;
    }
    if (payMode === 'bulk') {
      const unpaidTotal = payTargetRows
        .filter((row) => row.financePaymentStatus !== 'paid')
        .reduce((sum, row) => sum + (Number(row.totalPayout) || 0), 0);
      const combined = payTargetRows.reduce((sum, row) => sum + (Number(row.totalPayout) || 0), 0);
      const defaultPaid = toMoney(unpaidTotal > 0 ? unpaidTotal : combined);
      setDraft({
        paidAmount: String(defaultPaid),
        transactionId: '',
        paymentRemark: '',
        paymentDate: todayIso(),
      });
      return;
    }
    const row = payTargetRows[0];
    const existingPaid = toMoney(row.paidAmount);
    if (!isCamp(row) && row.financePaymentStatus !== 'paid') {
      // A new payment on top of anything already paid, so it starts with its own UTR.
      setDraft({
        paidAmount: String(toMoney(row.balance)),
        transactionId: '',
        paymentRemark: '',
        paymentDate: todayIso(),
      });
      return;
    }
    const defaultPaid = existingPaid > 0 ? existingPaid : toMoney(row.totalPayout);
    setDraft({
      paidAmount: String(defaultPaid),
      transactionId: row.transactionId || '',
      paymentRemark: row.paymentRemark || '',
      paymentDate: toApiDateValue(row.financeProcessedAt) || todayIso(),
    });
  }, [payMode, payTargetRows]);

  const settlementTotal = useMemo(() => {
    if (!payTargetRows.length) return 0;
    if (payMode === 'bulk') {
      return toMoney(payTargetRows.reduce((sum, row) => sum + (Number(row.totalPayout) || 0), 0));
    }
    const row = payTargetRows[0];
    return toMoney(isCamp(row) || row.financePaymentStatus === 'paid' ? row.totalPayout : row.balance);
  }, [payMode, payTargetRows]);

  const settlementStatus = useMemo(() => {
    if (targetPaid && targetType !== 'camp') return 'paid';
    // One payment closes a reimbursement, whatever the amount.
    if (targetType === 'reimbursement') return toMoney(draft.paidAmount) > 0 ? 'paid' : 'not_paid';
    return derivePayoutSettlementStatus(draft.paidAmount, settlementTotal);
  }, [draft.paidAmount, settlementTotal, targetPaid, targetType]);
  const settlementLabel = payoutSettlementLabel(settlementStatus);
  const needsPaymentProof = settlementRequiresPaymentProof(settlementStatus);

  const derivedBalance = useMemo(
    () => (targetType === 'reimbursement' && settlementStatus === 'paid'
      ? 0
      : toMoney(settlementTotal - toMoney(draft.paidAmount))),
    [draft.paidAmount, settlementStatus, settlementTotal, targetType],
  );

  function toggleCollapsed(groupId) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  function toggleRowSelected(id, checked) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(String(id));
      else next.delete(String(id));
      return next;
    });
  }

  function selectRows(list, checked) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const row of list) {
        const id = rowId(row);
        if (!id) continue;
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function savePayout() {
    if (!canEdit || !payTargetRows.length) return;
    setError('');
    setMsg('');

    const amount = toMoney(draft.paidAmount);
    if (draft.paidAmount === '' || draft.paidAmount == null || !Number.isFinite(Number(draft.paidAmount))) {
      setError('Enter a Paid Amount (use 0 for Not Paid).');
      return;
    }
    if (amount < 0) {
      setError('Paid Amount cannot be negative.');
      return;
    }
    if (targetType !== 'camp' && amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (targetType === 'vendor_bill' && amount > settlementTotal) {
      setError(`This bill has ${formatInr(settlementTotal)} left to pay.`);
      return;
    }
    if (needsPaymentProof) {
      if (!String(draft.transactionId || '').trim()) {
        setError('UTR / Transaction ID is required when Paid Amount is greater than zero.');
        return;
      }
      if (!String(draft.paymentDate || '').trim()) {
        setError('Payment Date is required when Paid Amount is greater than zero.');
          return;
      }
    }

    setBusy(true);
    try {
      if (payMode === 'bulk') {
        const { data: updated, message } = await api('/finance/camp-payouts/bulk', {
          method: 'POST',
          body: {
            ids: payTargetRows.map((row) => row._id),
            paidAmount: amount,
            transactionId: draft.transactionId,
            paymentRemark: draft.paymentRemark,
            paymentDate: draft.paymentDate,
          },
        });
        const byId = new Map((updated || []).map((row) => [rowId(row), row]));
        setRows((prev) => prev.map((row) => ({ ...row, ...byId.get(rowId(row)) })));
        setMsg(message || `Updated ${payTargetRows.length} camp payouts (${settlementLabel}).`);
        clearSelection();
      } else if (targetType !== 'camp') {
        if (targetType === 'vendor_bill') {
          await api(`/finance/vendor-bills/${target._id}/pay`, {
            method: 'POST',
            body: {
              paidAmount: amount,
              transactionId: draft.transactionId.trim(),
              paymentRemark: draft.paymentRemark,
              paymentDate: draft.paymentDate,
              expectedUpdatedAt: target.updatedAt,
            },
          });
        } else {
          await api(`/asset-requests/${target._id}/process`, {
            method: 'POST',
            body: {
              processAmount: amount,
              processReference: draft.transactionId.trim(),
              processRemark: draft.paymentRemark,
              paymentDate: draft.paymentDate,
            },
          });
        }
        await load();
        setMsg(`${target.payoutTypeLabel} ${target.campId} payment saved: ${settlementLabel}.`);
      } else {
        const selected = payTargetRows[0];
        const { data: updated } = await api(`/finance/camp-payouts/${selected._id}`, {
          method: 'PATCH',
          body: {
            paidAmount: amount,
            transactionId: draft.transactionId,
            paymentRemark: draft.paymentRemark,
            paymentDate: draft.paymentDate,
          },
        });
        setRows((prev) => prev.map((r) => (rowId(r) === rowId(updated) ? { ...r, ...updated } : r)));
        setMsg(`Payment saved: ${settlementLabel}.`);
      }
      setSavedCount((n) => n + 1);
    } catch (err) {
      setError(err.message || 'Failed to save payment');
    } finally {
      setBusy(false);
    }
  }

  async function downloadAllPayouts() {
    setExportBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('type', typeFilter);
      await downloadExcel(`/finance/payout-queue/export?${params}`, 'Payout_Queue.xlsx');
    } catch (err) {
      setError(err.message || 'Failed to download the payout queue');
    } finally {
      setExportBusy(false);
    }
  }

  async function downloadSelectedPayout() {
    if (!focusRow) return;
    setRowExportBusy(true);
    setError('');
    try {
      const campId = String(focusRow.campId || focusRow._id).replace(/[^\w.-]+/g, '_');
      await downloadExcel(
        `/finance/camp-payouts/${focusRow._id}/export`,
        `Camp_Finance_${campId}.xlsx`,
      );
    } catch (err) {
      setError(err.message || 'Failed to download camp payout');
    } finally {
      setRowExportBusy(false);
    }
  }

  function openPayeeDoc(url, label) {
    if (!String(url || '').trim()) {
      setError(`${label} is not uploaded in Contact Directory`);
      return;
    }
    openUploadView(url).catch((err) => {
      setError(err.message || `Could not open ${label}`);
    });
  }

  function beginPay(row) {
    const id = rowId(row);
    setSelectedIds(new Set());
    setFocusId(id);
    setError('');
    setMsg('');
  }

  const returnConfirmLabel = returnableRows.length === 1
    ? `Camp ${returnableRows[0].campId || '—'}`
    : `${returnableRows.length} camps`;

  function returnToCampFinancial() {
    if (!canReturn || !returnableRows.length) return;
    setReturnConfirmOpen(true);
  }

  async function executeReturnToCampFinancial() {
    if (!canReturn || !returnableRows.length) {
      setReturnConfirmOpen(false);
      return;
    }
    setReturnConfirmOpen(false);

    setReturnBusy(true);
    setError('');
    setMsg('');
    try {
      if (returnableRows.length === 1) {
        const { message } = await api(
          `/finance/camp-payouts/${returnableRows[0]._id}/return-to-camp-financial`,
          { method: 'POST', body: {} },
        );
        const removedId = rowId(returnableRows[0]);
        setRows((prev) => prev.filter((row) => rowId(row) !== removedId));
        setFocusId((prev) => (String(prev) === removedId ? '' : prev));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(removedId);
          return next;
        });
        setMsg(message || 'Camp returned to Camp One Financial.');
      } else {
        const { data, message } = await api('/finance/camp-payouts/bulk-return-to-camp-financial', {
          method: 'POST',
          body: { ids: returnableRows.map((row) => row._id) },
        });
        const returnedIds = new Set((data?.returned || []).map((row) => rowId(row)));
        setRows((prev) => prev.filter((row) => !returnedIds.has(rowId(row))));
        setFocusId((prev) => (returnedIds.has(String(prev)) ? '' : prev));
        clearSelection();
        const skipped = Array.isArray(data?.skipped) ? data.skipped.length : 0;
        setMsg(
          message
            || `Returned ${returnedIds.size} camp${returnedIds.size === 1 ? '' : 's'} to Camp One Financial`
            + (skipped ? ` (${skipped} Payment Done skipped)` : ''),
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to return camp to Camp One Financial');
    } finally {
      setReturnBusy(false);
    }
  }

  function renderCampRow(row) {
    const id = rowId(row);
    const checked = selectedIds.has(id);
    const isFocus = String(focusId) === id;
    const isPaid = String(row.financePaymentStatus || '') === 'paid';
    return (
      <tr
        key={id}
        className={`finance-payout-pivot-row${isFocus ? ' is-focus' : ''}${checked ? ' is-selected' : ''}`}
        onClick={() => setFocusId(id)}
      >
        <td className="finance-payout-col-check" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={checked}
            disabled={!isCamp(row)}
            title={isCamp(row) ? undefined : 'Pay bills and reimbursements one at a time'}
            onChange={(e) => toggleRowSelected(id, e.target.checked)}
            aria-label={`Select ${row.campId || row.payeeName || row.hcwName || id}`}
          />
        </td>
        {columns.map((column) => {
          if (column.kind === 'amount') {
            return (
              <td key={column.label} className="finance-payout-col-amount" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className={`finance-payout-amount-btn${isPaid ? ' is-paid' : ''}`}
                  onClick={() => beginPay(row)}
                  title={isPaid ? 'View payment details' : 'Pay amount'}
                >
                  {formatInr(row.totalPayout)}
                </button>
              </td>
            );
          }
          const value = column.value(row);
          return column.kind === 'money' ? (
            <td key={column.label} className="finance-payout-col-amount">{formatInr(value)}</td>
          ) : (
            <td key={column.label} className={column.className}>{value || '—'}</td>
          );
        })}
      </tr>
    );
  }

  function renderGroupRows(group) {
    const isCollapsed = collapsed.has(group.id);
    const campRows = group.rows.filter(isCamp);
    const unpaidCamps = campRows.filter((row) => row.financePaymentStatus !== 'paid');
    const allSelected = campRows.length > 0
      && campRows.every((row) => selectedIds.has(rowId(row)));
    const someSelected = group.rows.some((row) => selectedIds.has(rowId(row)));

    const header = (
      <tr key={`${group.id}-head`} className="finance-payout-pivot-group-row">
        <td className="finance-payout-col-check">
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => {
              if (el) el.indeterminate = !allSelected && someSelected;
            }}
            disabled={!campRows.length}
            onChange={(e) => selectRows(campRows, e.target.checked)}
            aria-label={`Select group ${group.label}`}
          />
        </td>
        <td colSpan={columns.length}>
          <div className="finance-payout-pivot-group-head">
            <button
              type="button"
              className="finance-payout-pivot-toggle"
              onClick={() => toggleCollapsed(group.id)}
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? 'Expand group' : 'Collapse group'}
            >
              <span className={`finance-payout-chevron${isCollapsed ? '' : ' is-open'}`} aria-hidden="true" />
            </button>
            <div className="finance-payout-pivot-group-title">
              <strong>{group.label}</strong>
              <div className="finance-payout-pivot-group-meta">
                <span>{group.campCount} item{group.campCount === 1 ? '' : 's'}</span>
                <span>{group.unpaidCount} unpaid</span>
                <span>{formatInr(group.totalPayout)}</span>
                {group.unpaidCount ? <span className="is-warn">{formatInr(group.unpaidPayout)} due</span> : null}
              </div>
            </div>
            {canWrite && unpaidCamps.length ? (
              <button
                type="button"
                className="btn secondary btn-compact"
                onClick={() => {
                  selectRows(unpaidCamps, true);
                  setFocusId('');
                }}
              >
                {unpaidCamps.length === group.unpaidCount ? 'Select unpaid' : 'Select unpaid camps'}
              </button>
            ) : null}
          </div>
        </td>
      </tr>
    );

    if (isCollapsed) return [header];

    return [header, ...group.rows.map((row) => renderCampRow(row))];
  }

  return (
    <div className="finance-hub">
      <section className="finance-hub-panel card finance-camp-payouts">
        <div className="finance-camp-payouts-toolbar">
          <div className="finance-docs-head finance-docs-head--embedded finance-payout-queue-head">
            <h3 className="finance-docs-title">{NAV.PAYOUT_QUEUE}</h3>
            <div className="finance-payout-pivot-summary" role="group" aria-label="Queue totals">
              <div className="finance-payout-metric">
                <span className="finance-payout-metric-label">Items</span>
                <strong>{pivot.totals.campCount}</strong>
              </div>
              <div className="finance-payout-metric">
                <span className="finance-payout-metric-label">Unpaid</span>
                <strong>{pivot.totals.unpaidCount}</strong>
              </div>
              <div className="finance-payout-metric">
                <span className="finance-payout-metric-label">Total</span>
                <strong>{formatInr(pivot.totals.totalPayout)}</strong>
              </div>
              <div className="finance-payout-metric is-warn">
                <span className="finance-payout-metric-label">Due</span>
                <strong>{formatInr(pivot.totals.unpaidPayout)}</strong>
              </div>
              {selectedIds.size ? (
                <div className="finance-payout-metric is-selected">
                  <span className="finance-payout-metric-label">Selected</span>
                  <strong>
                    {selectedIds.size} · {formatInr(
                      selectedRows.reduce((sum, row) => sum + (Number(row.totalPayout) || 0), 0),
                    )}
                  </strong>
                  <button type="button" className="btn secondary btn-compact" onClick={clearSelection}>
                    Clear
                  </button>
                </div>
              ) : null}
            </div>
            <div className="finance-camp-payouts-head-actions">
            <Link to="/camp-one/manage" className="btn secondary btn-compact">
              Open {MODULE.CAMP_MANAGEMENT}
            </Link>
              <a
                href="https://my.idfcfirst.bank.in/login"
                className="finance-bank-login-link"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="IDFC FIRST Bank login"
                title="IDFC FIRST Bank Login"
              >
                <img
                  className="finance-bank-login-link__logo"
                  src="/brand/idfc-first-bank.png"
                  alt="IDFC FIRST Bank"
                  width={132}
                  height={36}
                  decoding="async"
                />
              </a>
            </div>
          </div>

          <MasterFilterShell
            className="finance-camp-payouts-filters finance-camp-payouts-filters--pivot finance-camp-payouts-filters--queue"
            actions={
              <>
                <button type="button" className="btn secondary btn-compact" onClick={load} disabled={loading}>
                  {loading ? 'Loading…' : 'Refresh'}
                </button>
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  onClick={downloadAllPayouts}
                  disabled={exportBusy || loading}
                >
                  {exportBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
                </button>
              </>
            }
          >
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search client, payee, method, UTR…"
              aria-label="Search payout queue"
            />
            <AdaptiveSelect
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Payout type"
            >
              <option value="">All Types</option>
              {PAYOUT_TYPE_FILTERS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </AdaptiveSelect>
            <AdaptiveSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Payout status"
            >
              <option value="">{FILTER.ALL_STATUSES}</option>
              {PAYOUT_STATUS_FILTERS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </AdaptiveSelect>
            <AdaptiveSelect
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              aria-label="Group by"
            >
              <option value="">No Filter</option>
              {PAYOUT_PIVOT_DIMENSIONS.map((dim) => (
                <option key={dim.id} value={dim.id}>
                  {dim.label}
                </option>
              ))}
            </AdaptiveSelect>
          </MasterFilterShell>
        </div>

        <PageAlerts
          items={[
            error && { variant: 'error', message: error },
            msg && { variant: 'success', message: msg },
            truncatedAt && {
              variant: 'info',
              message: `Showing the latest ${truncatedAt} of each type. Search or filter to find older ones.`,
            },
          ].filter(Boolean)}
        />

        <div className="finance-camp-payouts-layout finance-camp-payouts-layout--pivot">
          <section className="finance-camp-payouts-list finance-payout-pivot-table-wrap" aria-label="Payout pivot queue">
            {loading && !rows.length ? <p className="muted finance-camp-payouts-empty">Loading…</p> : null}
            {!loading && !rows.length ? (
              <p className="muted finance-camp-payouts-empty">No payouts in the queue yet.</p>
            ) : (
              <table className="finance-payout-pivot-table">
                <thead>
                  <tr>
                    <th className="finance-payout-col-check" aria-label="Select" />
                    {columns.map((column) => (
                      <th key={column.label} className={column.kind ? 'finance-payout-col-amount' : column.headClass}>
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groupBy
                    ? pivot.groups.flatMap((group) => renderGroupRows(group))
                    : pivot.rows.map((row) => renderCampRow(row))}
                </tbody>
              </table>
            )}
          </section>

          <section
            className={`finance-camp-payouts-detail${payTargetRows.length ? '' : ' finance-camp-payouts-detail--empty'}`}
            aria-label="Payout details"
          >
            {!payTargetRows.length ? (
              <div className="finance-payout-empty-panel">
                <p className="finance-payout-empty-title">Select an amount to pay</p>
                <p className="muted">
                  Click an Amount in the queue to open bank details and settle the payout.
                </p>
              </div>
            ) : (
              <>
                <div className="finance-payout-settle">
                  <header className="finance-payout-settle__head">
                    <div>
                  <p className="finance-camp-payouts-section-label">
                    {payMode === 'bulk' ? 'Bulk payment' : (targetType === 'camp' ? 'Payment' : `${target.payoutTypeLabel} · ${target.campId}`)}
                  </p>
                  <h3>
                    {payMode === 'bulk'
                          ? `${payTargetRows.length} camps selected`
                      : (payTargetRows[0].payeeName || payTargetRows[0].hcwName || payTargetRows[0].campId || 'Payout')}
                  </h3>
                  {target.description && payMode === 'single' ? <p className="finance-payout-settle__sub">{target.description}</p> : null}
                </div>
                {targetType === 'vendor_bill' ? (
                    <Link className="btn secondary btn-compact" to={`/finance-one/vendor-bills/${target._id}`}>Open bill</Link>
                ) : null}
                {payMode === 'single' && focusRow && targetType === 'camp' ? (
                    <button
                      type="button"
                      className="btn secondary btn-compact"
                      disabled={rowExportBusy}
                      onClick={downloadSelectedPayout}
                    >
                      {rowExportBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
                    </button>
                ) : null}
                  </header>

                  <PayeePaidTotal
                    rows={payTargetRows}
                    refreshKey={savedCount}
                    pastPaymentsPending={pastPaymentsPending}
                  />

                  <div className="finance-payout-settle__grid">
                    {payMode === 'single' ? (
                      <>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Bank</span>
                          <strong className="finance-payout-cell__value" title={payTargetRows[0].bankName || ''}>
                            {payTargetRows[0].bankName || '—'}
                          </strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Account</span>
                          <strong className="finance-payout-cell__value" title={payTargetRows[0].accountNumber || ''}>
                            {payTargetRows[0].accountNumber || '—'}
                          </strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">IFSC</span>
                          <strong className="finance-payout-cell__value" title={payTargetRows[0].ifscCode || ''}>
                            {payTargetRows[0].ifscCode || '—'}
                          </strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">{targetPaid ? 'Status' : 'Status After Payment'}</span>
                          <strong className={`finance-payout-status-badge finance-payout-status-badge--${settlementStatus}`}>
                            {settlementLabel}
                          </strong>
                        </div>
                        <div className="finance-payout-cell finance-payout-cell--input">
                          <div className="finance-payout-cell__label-row">
                            <label className="finance-payout-cell__label" htmlFor="finance-payout-paid-amount">
                              {targetType === 'camp' || targetPaid ? 'Paid Amount' : 'Pay Now'}
                            </label>
                            {canEdit ? (
                              <button
                                type="button"
                                className="finance-payout-settle__fill-link"
                                onClick={() => setDraft((d) => ({ ...d, paidAmount: String(settlementTotal) }))}
                              >
                                Fill due
                              </button>
                            ) : null}
                          </div>
                          <div className="finance-payout-settle__amount-input">
                            <span className="finance-payout-settle__currency" aria-hidden="true">₹</span>
                            <input
                              id="finance-payout-paid-amount"
                              type="text"
                              inputMode="decimal"
                              value={draft.paidAmount}
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, paidAmount: e.target.value }))
                              }
                              placeholder="0"
                              required
                              disabled={!canEdit}
                            />
                          </div>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Balance</span>
                          <strong className="finance-payout-cell__value">{formatInr(derivedBalance)}</strong>
                        </div>
                        <div className={`finance-payout-cell finance-payout-cell--input${needsPaymentProof ? '' : ' is-optional'}`}>
                          <span className="finance-payout-cell__label">Payment Date</span>
                          <DateInput
                            className="finance-camp-payout-date"
                            label="Payment Date"
                            hideLabel
                            value={draft.paymentDate}
                            onChange={(next) =>
                              setDraft((d) => ({ ...d, paymentDate: next || '' }))
                            }
                            required={needsPaymentProof}
                            max={todayIso()}
                            disabled={!canEdit}
                          />
                        </div>
                        <div className={`finance-payout-cell finance-payout-cell--input${needsPaymentProof ? '' : ' is-optional'}`}>
                          <label className="finance-payout-cell__label" htmlFor="finance-payout-utr">Transaction ID / UTR</label>
                          <input
                            id="finance-payout-utr"
                            value={draft.transactionId}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, transactionId: e.target.value }))
                            }
                            required={needsPaymentProof}
                            placeholder={needsPaymentProof ? 'Enter UTR' : 'Optional'}
                            disabled={!canEdit}
                          />
                        </div>
                        <button
                          type="button"
                          className="finance-payout-cell finance-payout-cell--action"
                          disabled={!payTargetRows[0].panCardCopyUrl}
                          onClick={() => openPayeeDoc(payTargetRows[0].panCardCopyUrl, 'PAN Card')}
                        >
                          <span className="finance-payout-cell__label">Document</span>
                          <strong className="finance-payout-cell__value">View PAN Card</strong>
                        </button>
                        <button
                          type="button"
                          className="finance-payout-cell finance-payout-cell--action"
                          disabled={!payTargetRows[0].passbookCopyUrl}
                          onClick={() => openPayeeDoc(payTargetRows[0].passbookCopyUrl, 'Bank Account Proof')}
                        >
                          <span className="finance-payout-cell__label">Document</span>
                          <strong className="finance-payout-cell__value">View Bank Proof</strong>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Items</span>
                          <strong className="finance-payout-cell__value">{payTargetRows.length}</strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Due</span>
                          <strong className="finance-payout-cell__value">{formatInr(settlementTotal)}</strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Unpaid</span>
                          <strong className="finance-payout-cell__value">
                            {payTargetRows.filter((row) => row.financePaymentStatus !== 'paid').length}
                          </strong>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">{targetPaid ? 'Status' : 'Status After Payment'}</span>
                          <strong className={`finance-payout-status-badge finance-payout-status-badge--${settlementStatus}`}>
                            {settlementLabel}
                          </strong>
                        </div>
                        <div className="finance-payout-cell finance-payout-cell--input">
                          <div className="finance-payout-cell__label-row">
                            <label className="finance-payout-cell__label" htmlFor="finance-payout-paid-amount">
                              {targetType === 'camp' || targetPaid ? 'Paid Amount' : 'Pay Now'}
                            </label>
                            {canEdit ? (
                              <button
                                type="button"
                                className="finance-payout-settle__fill-link"
                                onClick={() => setDraft((d) => ({ ...d, paidAmount: String(settlementTotal) }))}
                              >
                                Fill due
                              </button>
                            ) : null}
                          </div>
                          <div className="finance-payout-settle__amount-input">
                            <span className="finance-payout-settle__currency" aria-hidden="true">₹</span>
                            <input
                              id="finance-payout-paid-amount"
                              type="text"
                              inputMode="decimal"
                              value={draft.paidAmount}
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, paidAmount: e.target.value }))
                              }
                              placeholder="0"
                              required
                              disabled={!canEdit}
                            />
                          </div>
                        </div>
                        <div className="finance-payout-cell">
                          <span className="finance-payout-cell__label">Balance</span>
                          <strong className="finance-payout-cell__value">{formatInr(derivedBalance)}</strong>
                        </div>
                        <div className={`finance-payout-cell finance-payout-cell--input${needsPaymentProof ? '' : ' is-optional'}`}>
                          <span className="finance-payout-cell__label">Payment Date</span>
                          <DateInput
                            className="finance-camp-payout-date"
                            label="Payment Date"
                            hideLabel
                            value={draft.paymentDate}
                            onChange={(next) =>
                              setDraft((d) => ({ ...d, paymentDate: next || '' }))
                            }
                            required={needsPaymentProof}
                            max={todayIso()}
                            disabled={!canEdit}
                          />
                        </div>
                        <div className={`finance-payout-cell finance-payout-cell--input${needsPaymentProof ? '' : ' is-optional'}`}>
                          <label className="finance-payout-cell__label" htmlFor="finance-payout-utr-bulk">Transaction ID / UTR</label>
                          <input
                            id="finance-payout-utr-bulk"
                            value={draft.transactionId}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, transactionId: e.target.value }))
                            }
                            required={needsPaymentProof}
                            placeholder={needsPaymentProof ? 'Enter UTR' : 'Optional'}
                            disabled={!canEdit}
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {canEdit && targetType === 'vendor_bill' && toMoney(target.paidAmount) > 0 ? (
                    <p className="finance-payout-settle__hint">
                      {formatInr(target.paidAmount)} of {formatInr(target.totalPayout)} already paid. Enter only this payment.
                    </p>
                  ) : null}
                  {canEdit && targetType === 'reimbursement' ? (
                    <p className="finance-payout-settle__hint">
                      Saving closes this reimbursement.
                      {toMoney(draft.paidAmount) > 0 && toMoney(draft.paidAmount) !== settlementTotal
                        ? ` The approved amount is ${formatInr(settlementTotal)}.`
                        : ''}
                    </p>
                  ) : null}
                  {canWrite && targetType === 'camp' && payMode === 'single' && target.financePaymentStatus === 'under_review' ? (
                    <p className="finance-payout-settle__hint">
                      {formatInr(payTargetRows[0].paidAmount)} already paid. Enter the total paid so far, including this payment.
                    </p>
                  ) : null}

                  {payMode === 'bulk' ? (
                    <p className="finance-payout-settle__hint">
                      Partial amounts split by each camp’s share of {formatInr(settlementTotal)}.
                    </p>
                  ) : null}

                  <div className="finance-payout-cell finance-payout-cell--remark">
                    <label className="finance-payout-cell__label" htmlFor="finance-payout-remark">Payment Remark</label>
                          <textarea
                      id="finance-payout-remark"
                            rows={2}
                            value={draft.paymentRemark}
                            onChange={(e) =>
                              setDraft((d) => ({ ...d, paymentRemark: e.target.value }))
                            }
                      placeholder="Optional note"
                      disabled={!canEdit}
                          />
                  </div>

                  {canEdit ? (
                    <div className="finance-payout-settle__actions">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={savePayout}
                      >
                        {busy
                          ? 'Saving…'
                          : payMode === 'bulk'
                            ? `Pay ${payTargetRows.length} items`
                            : 'Save payment'}
                      </button>
                      {canReturn && returnableRows.length ? (
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={returnBusy || busy}
                          onClick={returnToCampFinancial}
                        >
                          {returnBusy
                            ? 'Returning…'
                            : returnableRows.length > 1
                              ? `Return ${returnableRows.length} to Camp One`
                              : 'Return to Camp One Financial'}
                        </button>
                      ) : null}
                  </div>
                ) : (
                    <>
                  <p className="muted">
                    {targetType === 'camp'
                      ? 'You have read-only access to camp payouts.'
                      : target.payBlockedReason || 'This payment is complete.'}
                  </p>
                      {canReturn && returnableRows.length ? (
                        <div className="finance-payout-settle__actions">
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={returnBusy}
                            onClick={returnToCampFinancial}
                          >
                            {returnBusy
                              ? 'Returning…'
                              : returnableRows.length > 1
                                ? `Return ${returnableRows.length} to Camp One`
                                : 'Return to Camp One Financial'}
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </section>

      <ConfirmDialog
        open={returnConfirmOpen}
        title="Return to Camp One Financial"
        message={`Return ${returnConfirmLabel} to Camp One Financial (Pending Confirmation)? Revenue and payout amounts can be edited and Confirm Payment run again before re-submit.`}
        confirmLabel="Return to Financial"
        cancelLabel="Cancel"
        confirmVariant="danger"
        loading={returnBusy}
        onCancel={() => {
          if (!returnBusy) setReturnConfirmOpen(false);
        }}
        onConfirm={executeReturnToCampFinancial}
      />
    </div>
  );
}
