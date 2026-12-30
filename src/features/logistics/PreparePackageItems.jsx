import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import { StdDateInput } from '../../components/ui/StdDateTimeInputs.jsx';
import { formatDate } from '../../shared/dateFormat.js';
import { Field, PACKAGE_STATUSES } from './logisticsTxnShared.jsx';
import {
  batchOptionsFromLots,
  expiryOptionsFromLots,
  lineNeedsBatch,
  lineNeedsSerial,
  pickBatchFromLots,
  pickExpiryFromLots,
  serialOptionsFromLots,
} from './stockLots.js';

const withQty = (label, qty) => (qty ? `${label} (qty ${qty})` : label);

function LotSelect({ label, value, options, onChange, emptyText }) {
  return (
    <Field label={label} required>
      <AdaptiveSelect required aria-label={label} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{options.length ? `Select ${label.toLowerCase()}` : emptyText}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </AdaptiveSelect>
    </Field>
  );
}

/** Recalled goods are read off the pack: what was all sent out is not in the stock lists any more. */
function TypedLot({ item, hasBatch, hasSerial, onChange }) {
  const text = (label, key) => (
    <Field label={label} required>
      <input required aria-label={label} value={item[key] || ''} onChange={(e) => onChange({ [key]: e.target.value })} />
    </Field>
  );
  return (
    <>
      {hasBatch && text('Batch number', 'batchNumber')}
      {item.expiryApplicable && (
        <Field label="Expiry date" required>
          <StdDateInput
            required
            aria-label="Expiry date"
            value={item.expiryDate || ''}
            onChange={(e) => onChange({ expiryDate: e.target.value })}
          />
        </Field>
      )}
      {hasSerial && text('Serial number', 'serialNumber')}
    </>
  );
}

/**
 * The products going into one package. Each keeps its own status, quantity, batch, expiry and serial.
 * `comingBack`: a recall, so the batch is typed instead of picked from stock.
 */
export default function PreparePackageItems({ items, lotsByProductId, uomLabel, onChange, comingBack = false }) {
  return items.map((item, index) => {
    const lots = lotsByProductId[String(item.productId || '')] || [];
    const noStock = item.packageStatus === 'No stock';
    const fromStock = !noStock && !comingBack;
    const partial = item.packageStatus === 'Partially ready';
    const hasSerial = lineNeedsSerial(item.trackingKind);
    const hasBatch = lineNeedsBatch(item.trackingKind);
    const uom = uomLabel(item.uomId);
    const pick = (lot) =>
      onChange(index, {
        batchNumber: hasBatch ? lot.batchNumber : '',
        expiryDate: item.expiryApplicable ? lot.expiryDate : '',
        ...(hasSerial ? { serialNumber: '' } : {}),
      });
    return (
      <fieldset className="logistics-package-item" key={item.requestLineKey}>
        <legend>
          {items.length > 1 ? `${index + 1}. ` : ''}
          {item.productName || '-'}
          <span className="muted"> · {item.productType || 'Product'}</span>
        </legend>
        <div className="logistics-prepare-grid logistics-prepare-grid--goods">
          <Field label="Package status" required>
            <AdaptiveSelect
              required
              aria-label="Package status"
              value={item.packageStatus || ''}
              onChange={(e) =>
                onChange(index, {
                  packageStatus: e.target.value,
                  ...(e.target.value === 'Partially ready' ? {} : { qty: String(item.requestedQty) }),
                })
              }
            >
              {PACKAGE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </AdaptiveSelect>
          </Field>
          <Field label={uom ? `Qty · ${uom}` : 'Qty'} required={partial}>
            <input
              type="number"
              min="0.01"
              max={item.requestedQty}
              step="any"
              required={partial}
              readOnly={!partial}
              className={partial ? undefined : 'is-readonly'}
              value={item.qty}
              onChange={(e) => onChange(index, { qty: e.target.value })}
            />
          </Field>
          {!noStock && comingBack && (
            <TypedLot item={item} hasBatch={hasBatch} hasSerial={hasSerial} onChange={(changes) => onChange(index, changes)} />
          )}
          {fromStock && hasBatch ? (
            <LotSelect
              label="Batch number"
              value={item.batchNumber}
              options={batchOptionsFromLots(lots, item.expiryDate).map((o) => ({ value: o.value, label: withQty(o.value, o.qty) }))}
              onChange={(value) => pick(pickBatchFromLots(lots, value, item.expiryDate))}
              emptyText="No batch in stock"
            />
          ) : null}
          {fromStock && item.expiryApplicable ? (
            <LotSelect
              label="Expiry date"
              value={item.expiryDate}
              options={expiryOptionsFromLots(lots, item.batchNumber).map((o) => ({ value: o.value, label: withQty(formatDate(o.value) || o.value, o.qty) }))}
              onChange={(value) => pick(pickExpiryFromLots(lots, value, item.batchNumber))}
              emptyText="No expiry in stock"
            />
          ) : null}
          {fromStock && hasSerial ? (
            <LotSelect
              label="Serial number"
              value={item.serialNumber}
              options={serialOptionsFromLots(lots, item.batchNumber, item.expiryDate).map((serial) => ({ value: serial, label: serial }))}
              onChange={(serialNumber) => onChange(index, { serialNumber })}
              emptyText="No serial in stock"
            />
          ) : null}
        </div>
      </fieldset>
    );
  });
}
