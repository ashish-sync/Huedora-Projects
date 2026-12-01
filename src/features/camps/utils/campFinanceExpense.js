/**
 * Client mirror of Server campFinanceExpense (FIN-15).
 * Stable codes are the contract; display names are fallbacks when API omits values.
 */

export const CAMP_FINANCE_EXPENSE_CATEGORY_CODE = 'HCO';
export const CAMP_FINANCE_EXPENSE_SUB_CATEGORY_CODE = 'COHV';

/** Fallback display names — Server stamps live Expense Master names on submit. */
export const CAMP_FINANCE_EXPENSE_CATEGORY = 'Healthcare Operations';
export const CAMP_FINANCE_EXPENSE_SUB_CATEGORY = 'Camp Operations & Home Visits';

export function campFinanceExpenseDefaults() {
  return {
    expenseCategoryCode: CAMP_FINANCE_EXPENSE_CATEGORY_CODE,
    expenseSubCategoryCode: CAMP_FINANCE_EXPENSE_SUB_CATEGORY_CODE,
    expenseCategory: CAMP_FINANCE_EXPENSE_CATEGORY,
    expenseSubCategory: CAMP_FINANCE_EXPENSE_SUB_CATEGORY,
  };
}
