/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildLocalFinanceMetaFallback, LOCAL_VENDOR_BILL_ALLOWED_TRANSITIONS } from './financeMeta.js';

describe('financeMeta (W2 client FIN-01 / FIN-04)', () => {
  it('documents Expense Master vs Finance categories boundary', () => {
    const meta = buildLocalFinanceMetaFallback();
    expect(meta.expenseSourceOfTruth.movementExpenseMaster.stableCodes).toEqual({
      campCategory: 'HCO',
      campSubCategory: 'COHV',
    });
  });

  it('vendor bill transitions match Server FIN-04 matrix', () => {
    expect(LOCAL_VENDOR_BILL_ALLOWED_TRANSITIONS.draft).toContain('submitted');
    expect(LOCAL_VENDOR_BILL_ALLOWED_TRANSITIONS.paid).toEqual([]);
    const meta = buildLocalFinanceMetaFallback();
    expect(meta.vendorBill.allowedTransitions.verified).toEqual([
      'approved',
      'rejected',
      'cancelled',
    ]);
  });
});
