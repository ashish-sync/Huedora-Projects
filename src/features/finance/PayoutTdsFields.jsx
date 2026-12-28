import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import { formatInr } from './campPayoutPivot.js';
import { PAYOUT_TDS_RATES, payoutTds } from './campPayoutSettlement.js';

/**
 * TDS for the camps in the panel. Paid Amount stays the full amount, before TDS.
 * `amounts`: that Paid Amount for each camp. `alreadySent`: what reached the bank in earlier part payments.
 */
export default function PayoutTdsFields({ rate, onRate, amounts, alreadySent = 0, paid = false, disabled = false }) {
  const { tds, toBank } = payoutTds(amounts, rate);
  const sending = Math.round((toBank - (paid ? 0 : alreadySent)) * 100) / 100;
  return (
    <>
      <div className="finance-payout-cell finance-payout-cell--input">
        <span className="finance-payout-cell__label">TDS Rate</span>
        <AdaptiveSelect value={rate} onChange={(e) => onRate(e.target.value)} disabled={disabled} aria-label="TDS Rate">
          <option value="">Not entered</option>
          {PAYOUT_TDS_RATES.map((r) => (
            <option key={r} value={String(r)}>{r ? `${r}%` : 'No TDS (0%)'}</option>
          ))}
        </AdaptiveSelect>
      </div>
      <div className="finance-payout-cell">
        <span className="finance-payout-cell__label">TDS Amount</span>
        <strong className="finance-payout-cell__value">{rate === '' ? '—' : formatInr(tds)}</strong>
      </div>
      <div className="finance-payout-cell">
        <span className="finance-payout-cell__label">{paid ? 'Sent to Bank' : 'Transfer to Bank Now'}</span>
        <strong className="finance-payout-cell__value">{formatInr(Math.max(0, sending))}</strong>
      </div>
    </>
  );
}
