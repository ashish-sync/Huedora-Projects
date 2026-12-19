import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageAlerts } from '../../components/ui/FeedbackBanner.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { formatDate } from '../../shared/dateFormat.js';
import { ACTION, NAV } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatInr } from './campPayoutPivot.js';
import { PAYMENT_TYPES, filterLedgerPayees, financialYearLabel, plural, sumLedger } from './payeeLedger.js';
import './finance-commercial.css';

/** Payees drawn at a time; totals and search always cover all of them. */
const PAGE_SIZE = 100;

const PAYMENT_COLUMNS = [
  { key: 'date', label: 'Payment Date', width: '12%', render: (row) => (row.paidOn ? formatDate(row.paidOn) : '—') },
  { key: 'type', label: 'Type', width: '13%', render: (row) => row.sourceLabel },
  { key: 'reference', label: 'Reference', width: '16%', render: (row) => <CellText>{row.sourceRef || '—'}</CellText> },
  { key: 'details', label: 'Details', render: (row) => <CellText sub={row.remark}>{row.description || '—'}</CellText> },
  {
    key: 'utr',
    label: 'UTR',
    width: '20%',
    render: (row) => (
      <div className="finance-ledger-tagged">
        <span>{row.transactionId || '—'}</span>
        {row.kind === 'correction' ? <CellStatus tone="warn">Correction</CellStatus> : null}
        {row.kind !== 'correction' && row.imported ? (
          <CellStatus title="Made before the ledger existed. Earlier part payments may be combined here.">Imported</CellStatus>
        ) : null}
      </div>
    ),
  },
  { key: 'amount', label: 'Amount', width: '13%', align: 'right', render: (row) => formatInr(row.amount) },
];

const PAYEE_COLUMNS = [
  {
    key: 'pan',
    label: 'PAN',
    width: '15%',
    render: (payee) => (
      <div className="finance-ledger-tagged">
        {payee.pan ? <span>{payee.pan}</span> : <CellStatus tone="warn">PAN missing</CellStatus>}
        {payee.panInvalid ? <CellStatus tone="warn">Check PAN</CellStatus> : null}
      </div>
    ),
  },
  {
    key: 'name',
    label: 'Payee Name',
    render: (payee) => (
      <CellText strong sub={payee.otherNames.length ? `Also paid as ${payee.otherNames.join(', ')}` : ''}>
        {payee.payeeName}
      </CellText>
    ),
  },
  ...PAYMENT_TYPES.map((item) => ({
    key: item.id,
    label: item.label,
    width: '12%',
    align: 'right',
    render: (payee) => (payee.byType[item.id] ? formatInr(payee.byType[item.id]) : '—'),
  })),
  { key: 'total', label: 'Total Paid', width: '13%', align: 'right', render: (payee) => <strong>{formatInr(payee.total)}</strong> },
  { key: 'last', label: 'Last Paid On', width: '11%', render: (payee) => (payee.lastPaidOn ? formatDate(payee.lastPaidOn) : '—') },
];

export default function FinancePayeeLedgerPage() {
  const { can } = useAuth();
  const canWrite = can('finance:write') || can('*');
  const [ledger, setLedger] = useState(null);
  const [pending, setPending] = useState(null);
  const [year, setYear] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [openKeys, setOpenKeys] = useState(() => new Set());
  const [shown, setShown] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ledgerRes, pendingRes] = await Promise.all([
        api(`/finance/payment-ledger${year ? `?fy=${year}` : ''}`),
        api('/finance/payment-ledger/pending'),
      ]);
      setLedger(ledgerRes.data);
      setPending(pendingRes.data);
      setOpenKeys(new Set());
    } catch (err) {
      setError(err.message || 'Could not load the payee ledger');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    load();
  }, [load]);

  const payees = useMemo(() => filterLedgerPayees(ledger?.payees, { q, type }), [ledger, q, type]);
  const totals = useMemo(() => sumLedger(payees), [payees]);

  // Back to the first page when the list changes. Done while rendering, not in an effect, so it can't undo a "Show more" click.
  const [shownFor, setShownFor] = useState(payees);
  if (shownFor !== payees) {
    setShownFor(payees);
    setShown(PAGE_SIZE);
  }

  async function run(name, action, fallback) {
    setBusy(name);
    setError('');
    setMsg('');
    try {
      await action();
    } catch (err) {
      setError(err.message || fallback);
    } finally {
      setBusy('');
    }
  }

  const sync = () => run('sync', async () => {
    const { data } = await api('/finance/payment-ledger/sync', { method: 'POST', body: {} });
    await load();
    setMsg([
      data.payments ? `Added ${plural(data.payments, 'payment')} (${formatInr(data.amount)}).` : '',
      data.pans ? `Filled in the PAN on ${plural(data.pans, 'payment')}.` : '',
    ].filter(Boolean).join(' ') || 'The ledger is up to date.');
  }, 'Could not update the ledger');

  const download = () => run('export', () => downloadExcel(
    `/finance/payment-ledger/export?fy=${ledger.financialYear}`,
    `Payee_Ledger_${ledger.financialYear}.xlsx`,
  ), 'Failed to download the payee ledger');

  function toggle(key) {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const pendingText = [
    pending?.payments ? `${plural(pending.payments, 'past payment')} (${formatInr(pending.amount)}) not in the ledger yet` : '',
    pending?.pans ? `${plural(pending.pans, 'payment')} can now be matched to a PAN` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className="finance-hub">
      <section className="finance-hub-panel card finance-camp-payouts finance-ledger">
        <div className="finance-camp-payouts-toolbar">
          <div className="finance-docs-head finance-docs-head--embedded finance-payout-queue-head">
            <h3 className="finance-docs-title">{NAV.PAYEE_LEDGER}</h3>
            <div className="finance-payout-pivot-summary" role="group" aria-label="Ledger totals">
              <div className="finance-payout-metric">
                <span className="finance-payout-metric-label">Payees</span>
                <strong>{payees.length}</strong>
              </div>
              <div className="finance-payout-metric">
                <span className="finance-payout-metric-label">Total Paid</span>
                <strong>{formatInr(totals.total)}</strong>
              </div>
              {PAYMENT_TYPES.map((item) => (
                <div className="finance-payout-metric" key={item.id}>
                  <span className="finance-payout-metric-label">{item.label}</span>
                  <strong>{formatInr(totals.byType[item.id])}</strong>
                </div>
              ))}
              {totals.panMissing ? (
                <div className="finance-payout-metric is-warn">
                  <span className="finance-payout-metric-label">PAN Missing</span>
                  <strong>{totals.panMissing}</strong>
                </div>
              ) : null}
            </div>
          </div>
          <MasterFilterShell
            className="finance-camp-payouts-filters finance-camp-payouts-filters--pivot"
            actions={(
              <>
                <button type="button" className="btn secondary btn-compact" onClick={load} disabled={loading}>
                  {loading ? 'Loading…' : 'Refresh'}
                </button>
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  onClick={download}
                  disabled={!ledger || loading || Boolean(busy)}
                >
                  {busy === 'export' ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
                </button>
              </>
            )}
          >
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search PAN, payee, UTR, reference…"
              aria-label="Search payee ledger"
            />
            <AdaptiveSelect
              value={year || ledger?.financialYear || ''}
              onChange={(e) => setYear(e.target.value)}
              aria-label="Financial year"
            >
              {(ledger?.years || []).map((value) => (
                <option key={value} value={value}>{financialYearLabel(value)}</option>
              ))}
              <option value="all">All years</option>
            </AdaptiveSelect>
            <AdaptiveSelect value={type} onChange={(e) => setType(e.target.value)} aria-label="Payment type">
              <option value="">All types</option>
              {PAYMENT_TYPES.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </AdaptiveSelect>
          </MasterFilterShell>

          {pendingText ? (
            <div className="finance-ledger-pending" role="status">
              <span>{pendingText}</span>
              {canWrite ? (
                <button type="button" className="btn btn-compact" onClick={sync} disabled={Boolean(busy)}>
                  {busy === 'sync' ? 'Adding…' : 'Add to ledger'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <PageAlerts
          items={[
            error && { variant: 'error', message: error },
            msg && { variant: 'success', message: msg },
          ].filter(Boolean)}
        />

        <div className="finance-ledger-list">
          <DataTable
            label={NAV.PAYEE_LEDGER}
            embedded
            minWidth={960}
            columns={PAYEE_COLUMNS}
            rows={payees.slice(0, shown)}
            rowKey={(payee) => payee.key}
            loading={loading}
            empty={ledger ? {
              title: ledger.payees.length ? 'No payees match these filters.' : 'No payments recorded for this period yet.',
            } : undefined}
            expand={{
              open: openKeys,
              onToggle: toggle,
              label: (payee, open) => `${open ? 'Hide' : 'Show'} payments to ${payee.payeeName}`,
              render: (payee) => (
                <DataTable
                  label={`Payments to ${payee.payeeName}`}
                  embedded
                  columns={PAYMENT_COLUMNS}
                  rows={payee.payments}
                />
              ),
            }}
          />
          {payees.length > shown ? (
            <div className="finance-ledger-more">
              <span className="muted">Showing {shown} of {payees.length} payees</span>
              <button type="button" className="btn secondary btn-compact" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                Show more
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
