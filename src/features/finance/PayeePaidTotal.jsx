import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { FINANCE_PATH } from '../../shared/moduleRoutes.js';
import { formatInr } from './campPayoutPivot.js';

/** Paid so far this financial year to the PAN behind each selected payee. */
export default function PayeePaidTotal({ rows = [], refreshKey, pastPaymentsPending = false }) {
  const list = (key) => [...new Set(rows.map((row) => String(row[key] || '')).filter(Boolean))].sort().join(',');
  const contactIds = list('payeeContactId');
  // A bill can carry both links; the contact's PAN is the one the payment is recorded under.
  const supplierIds = [...new Set(rows.filter((row) => !row.payeeContactId && row.payeeSupplierId)
    .map((row) => String(row.payeeSupplierId)))].sort().join(',');
  const ids = contactIds || supplierIds ? `${contactIds}|${supplierIds}` : '';
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!ids) return undefined;
    let active = true;
    api(`/finance/payment-ledger/payee-totals?${new URLSearchParams({ contactIds, supplierIds })}`)
      .then(({ data }) => active && setResult({ ids, data }))
      .catch(() => active && setResult({ ids, data: null }));
    return () => {
      active = false;
    };
  }, [ids, contactIds, supplierIds, refreshKey]);

  if (!ids || result?.ids !== ids) return null;
  if (!result.data) {
    return <p className="finance-payout-settle__hint">Could not load the total paid to this payee.</p>;
  }
  if (!result.data.payees?.length) return null;
  const { financialYear, payees } = result.data;
  return (
    <div className="finance-payee-total" aria-label="Paid this year">
      <span className="finance-payout-cell__label">Paid in FY {financialYear}</span>
      <ul>
        {payees.map((payee) => (
          <li key={`${payee.pan}-${payee.payeeName}`}>
            <span>
              {payees.length > 1 ? `${payee.payeeName} · ` : ''}
              {payee.panMissing ? <em>PAN missing</em> : `PAN ${payee.pan}`}
            </span>
            <strong>{formatInr(payee.total)}</strong>
          </li>
        ))}
      </ul>
      {pastPaymentsPending ? (
        <p>
          Some past payments are not counted yet. Add them in <Link to={FINANCE_PATH.PAYEE_LEDGER}>Payee Ledger</Link>.
        </p>
      ) : null}
    </div>
  );
}
