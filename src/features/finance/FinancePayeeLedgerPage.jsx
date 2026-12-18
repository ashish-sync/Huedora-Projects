import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { PageAlerts } from '../../components/ui/FeedbackBanner.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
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

function PaymentRows({ payee }) {
  return (
    <table className="finance-ledger-payments">
      <thead>
        <tr>
          <th>Payment Date</th>
          <th>Type</th>
          <th>Reference</th>
          <th>Details</th>
          <th>UTR</th>
          <th className="finance-payout-col-amount">Amount</th>
        </tr>
      </thead>
      <tbody>
        {payee.payments.map((row) => (
          <tr key={row._id}>
            <td className="finance-payout-col-date">{row.paidOn ? formatDate(row.paidOn) : '—'}</td>
            <td>{row.sourceLabel}</td>
            <td>{row.sourceRef || '—'}</td>
            <td>
              {row.description || '—'}
              {row.remark ? <span className="finance-ledger-note">{row.remark}</span> : null}
            </td>
            <td>
              {row.transactionId || '—'}
              {row.kind === 'correction' ? <span className="finance-ledger-tag is-warn">Correction</span> : null}
              {row.kind !== 'correction' && row.imported ? (
                <span className="finance-ledger-tag" title="Made before the ledger existed. Earlier part payments may be combined here.">
                  Imported
                </span>
              ) : null}
            </td>
            <td className="finance-payout-col-amount">{formatInr(row.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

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

        <div className="finance-ledger-table-wrap">
          {loading && !ledger ? <p className="muted finance-camp-payouts-empty">Loading…</p> : null}
          {ledger && !payees.length ? (
            <p className="muted finance-camp-payouts-empty">
              {ledger.payees.length ? 'No payees match these filters.' : 'No payments recorded for this period yet.'}
            </p>
          ) : null}
          {payees.length ? (
            <table className="finance-payout-pivot-table finance-ledger-table">
              <thead>
                <tr>
                  <th className="finance-payout-col-check" aria-label="Expand" />
                  <th>PAN</th>
                  <th>Payee Name</th>
                  {PAYMENT_TYPES.map((item) => (
                    <th key={item.id} className="finance-payout-col-amount">{item.label}</th>
                  ))}
                  <th className="finance-payout-col-amount">Total Paid</th>
                  <th>Last Paid On</th>
                </tr>
              </thead>
              <tbody>
                {payees.slice(0, shown).map((payee) => {
                  const open = openKeys.has(payee.key);
                  return (
                    <Fragment key={payee.key}>
                      <tr className="finance-payout-pivot-row" onClick={() => toggle(payee.key)}>
                        <td className="finance-payout-col-check">
                          <button
                            type="button"
                            className="finance-payout-pivot-toggle"
                            aria-expanded={open}
                            aria-label={`${open ? 'Hide' : 'Show'} payments to ${payee.payeeName}`}
                          >
                            <span className={`finance-payout-chevron${open ? ' is-open' : ''}`} aria-hidden="true" />
                          </button>
                        </td>
                        <td className="finance-ledger-pan">
                          {payee.pan || <span className="finance-ledger-tag is-warn is-only">PAN missing</span>}
                          {payee.panInvalid ? <span className="finance-ledger-tag is-warn">Check PAN</span> : null}
                        </td>
                        <td>
                          {payee.payeeName}
                          {payee.otherNames.length ? (
                            <span className="finance-ledger-note">Also paid as {payee.otherNames.join(', ')}</span>
                          ) : null}
                        </td>
                        {PAYMENT_TYPES.map((item) => (
                          <td key={item.id} className="finance-payout-col-amount">
                            {payee.byType[item.id] ? formatInr(payee.byType[item.id]) : '—'}
                          </td>
                        ))}
                        <td className="finance-payout-col-amount"><strong>{formatInr(payee.total)}</strong></td>
                        <td className="finance-payout-col-date">{payee.lastPaidOn ? formatDate(payee.lastPaidOn) : '—'}</td>
                      </tr>
                      {open ? (
                        <tr className="finance-ledger-detail">
                          <td colSpan={5 + PAYMENT_TYPES.length}><PaymentRows payee={payee} /></td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          ) : null}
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
