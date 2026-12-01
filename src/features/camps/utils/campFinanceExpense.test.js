import { describe, it, expect } from 'vitest';
import {
  CAMP_FINANCE_EXPENSE_CATEGORY_CODE,
  CAMP_FINANCE_EXPENSE_SUB_CATEGORY_CODE,
  campFinanceExpenseDefaults,
} from './campFinanceExpense.js';

describe('campFinanceExpense (client FIN-15)', () => {
  it('mirrors Server stable codes HCO / COHV', () => {
    expect(CAMP_FINANCE_EXPENSE_CATEGORY_CODE).toBe('HCO');
    expect(CAMP_FINANCE_EXPENSE_SUB_CATEGORY_CODE).toBe('COHV');
    const defaults = campFinanceExpenseDefaults();
    expect(defaults.expenseCategoryCode).toBe('HCO');
    expect(defaults.expenseSubCategoryCode).toBe('COHV');
    expect(defaults.expenseCategory).toBeTruthy();
    expect(defaults.expenseSubCategory).toBeTruthy();
  });
});
