/**
 * Client consumer for GET /finance/meta (W2 FIN-01 / FIN-04).
 */

import { api } from '../../shared/api.js';
import {
  VENDOR_BILL_STATUSES,
  VENDOR_BILL_STATUS_LABELS,
  VENDOR_BILL_EDITABLE_STATUSES,
  VENDOR_BILL_PAYABLE_STATUSES,
} from './vendorBillConstants.js';

let cached = null;

export const LOCAL_VENDOR_BILL_ALLOWED_TRANSITIONS = Object.freeze({
  draft: ['submitted', 'cancelled'],
  submitted: ['under_verification', 'cancelled'],
  under_verification: ['verified', 'draft', 'cancelled'],
  verified: ['approved', 'rejected', 'cancelled'],
  approved: ['partially_paid', 'paid', 'cancelled'],
  rejected: ['draft', 'submitted', 'cancelled'],
  partially_paid: ['paid', 'cancelled'],
  paid: [],
  cancelled: [],
});

export function buildLocalFinanceMetaFallback() {
  return {
    version: 'finance-meta-local-fallback',
    expenseSourceOfTruth: {
      financeExpenseCategories: { endpoint: '/finance/meta' },
      movementExpenseMaster: {
        endpoint: '/logistics/expense-master',
        stableCodes: { campCategory: 'HCO', campSubCategory: 'COHV' },
      },
    },
    vendorBill: {
      statuses: VENDOR_BILL_STATUSES,
      statusLabels: VENDOR_BILL_STATUS_LABELS,
      editableStatuses: [...VENDOR_BILL_EDITABLE_STATUSES],
      payableStatuses: [...VENDOR_BILL_PAYABLE_STATUSES],
      allowedTransitions: LOCAL_VENDOR_BILL_ALLOWED_TRANSITIONS,
    },
  };
}

export async function fetchFinanceMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/finance/meta');
    const data = res?.data || res;
    if (data?.vendorBill || data?.expenseCategories) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalFinanceMetaFallback();
  return cached;
}

export function clearFinanceMetaCache() {
  cached = null;
}
