/** Tracking rules per product, and picking a batch, expiry or serial from the stock lots. */
import { FALLBACK_CAT_DEFAULTS, resolveProductType } from './logisticsTxnShared.jsx';

export function lineTrackingMeta(productType, product, categoryDefaults) {
  const type = resolveProductType(productType || product?.productType || '');
  const defaults = categoryDefaults?.[type] || FALLBACK_CAT_DEFAULTS[type] || {};
  const trackingKind = product?.trackingKind || defaults.trackingKind || 'None';
  const expiryApplicable =
    product?.expiryApplicable != null ? !!product.expiryApplicable : !!defaults.expiryApplicable;
  return { trackingKind, expiryApplicable };
}

export function lineNeedsSerial(trackingKind) {
  return trackingKind === 'Serial' || trackingKind === 'Batch + Serial';
}

export function lineNeedsBatch(trackingKind) {
  return trackingKind === 'Batch' || trackingKind === 'Batch + Serial';
}

export function lineBatchOrSerial(line) {
  const kind = line.trackingKind || 'None';
  if (kind === 'None') return 'N/A';
  if (kind === 'Serial') return String(line.serialNumber || '').trim();
  if (kind === 'Batch') return String(line.batchNumber || '').trim();
  // Batch + Serial: prefer combined, fall back to either
  const serial = String(line.serialNumber || '').trim();
  const batch = String(line.batchNumber || '').trim();
  if (serial && batch) return `${batch} / ${serial}`;
  return serial || batch;
}

/** Aggregate Available inward stock rows into batch/expiry lots (FEFO order). */
export function normalizeStockLots(rows = []) {
  const byKey = new Map();
  for (const row of rows) {
    const qty = Number(row.quantity ?? row.qty) || 0;
    if (qty <= 0) continue;
    const batchNumber = String(row.batchNumber || '').trim();
    const expiryDate = String(row.expiryDate || '').slice(0, 10);
    const serialNumber = String(row.serialNumber || '').trim();
    const key = `${batchNumber}|${expiryDate}|${serialNumber}`;
    const prev = byKey.get(key);
    if (prev) {
      prev.qty += qty;
    } else {
      byKey.set(key, { batchNumber, expiryDate, serialNumber, qty });
    }
  }
  return [...byKey.values()].sort((a, b) => {
    if (a.expiryDate && b.expiryDate) return a.expiryDate.localeCompare(b.expiryDate);
    if (a.expiryDate) return -1;
    if (b.expiryDate) return 1;
    return String(a.batchNumber).localeCompare(String(b.batchNumber));
  });
}

export function batchOptionsFromLots(lots, expiryFilter = '') {
  const seen = new Set();
  const out = [];
  for (const lot of lots) {
    if (!lot.batchNumber) continue;
    if (expiryFilter && lot.expiryDate && lot.expiryDate !== expiryFilter) continue;
    if (seen.has(lot.batchNumber)) continue;
    seen.add(lot.batchNumber);
    const qty = lots
      .filter(
        (l) =>
          l.batchNumber === lot.batchNumber &&
          (!expiryFilter || !l.expiryDate || l.expiryDate === expiryFilter)
      )
      .reduce((sum, l) => sum + (Number(l.qty) || 0), 0);
    out.push({ value: lot.batchNumber, qty });
  }
  return out;
}

export function expiryOptionsFromLots(lots, batchFilter = '') {
  const seen = new Set();
  const out = [];
  for (const lot of lots) {
    if (!lot.expiryDate) continue;
    if (batchFilter && lot.batchNumber && lot.batchNumber !== batchFilter) continue;
    if (seen.has(lot.expiryDate)) continue;
    seen.add(lot.expiryDate);
    const qty = lots
      .filter(
        (l) =>
          l.expiryDate === lot.expiryDate &&
          (!batchFilter || !l.batchNumber || l.batchNumber === batchFilter)
      )
      .reduce((sum, l) => sum + (Number(l.qty) || 0), 0);
    out.push({ value: lot.expiryDate, qty });
  }
  return out;
}

export function serialOptionsFromLots(lots, batchFilter = '', expiryFilter = '') {
  const seen = new Set();
  const out = [];
  for (const lot of lots) {
    if (!lot.serialNumber) continue;
    if (batchFilter && lot.batchNumber && lot.batchNumber !== batchFilter) continue;
    if (expiryFilter && lot.expiryDate && lot.expiryDate !== expiryFilter) continue;
    if (seen.has(lot.serialNumber)) continue;
    seen.add(lot.serialNumber);
    out.push(lot.serialNumber);
  }
  return out;
}

export function pickBatchFromLots(lots, batchNumber, currentExpiry = '') {
  const batch = String(batchNumber || '').trim();
  const expiries = expiryOptionsFromLots(lots, batch).map((o) => o.value);
  let expiryDate = String(currentExpiry || '').slice(0, 10);
  if (batch && expiries.length === 1) {
    expiryDate = expiries[0];
  } else if (expiryDate && expiries.length && !expiries.includes(expiryDate)) {
    expiryDate = '';
  }
  return { batchNumber: batch, expiryDate };
}

export function pickExpiryFromLots(lots, expiryDate, currentBatch = '') {
  const expiry = String(expiryDate || '').slice(0, 10);
  const batches = batchOptionsFromLots(lots, expiry).map((o) => o.value);
  let batchNumber = String(currentBatch || '').trim();
  if (expiry && batches.length === 1) {
    batchNumber = batches[0];
  } else if (batchNumber && batches.length && !batches.includes(batchNumber)) {
    batchNumber = '';
  }
  return { batchNumber, expiryDate: expiry };
}
