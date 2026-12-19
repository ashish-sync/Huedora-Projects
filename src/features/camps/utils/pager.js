import { PAGE_SIZE_OPTIONS } from '../constants/pagination.js';

/** Page controls of a DataTable from a Camp One `pagination` envelope; none while there is nothing to page. */
export function campPager(pagination, pageSize, onPageChange, onLimitChange) {
  if (!pagination?.total) return undefined;
  return {
    page: pagination.page,
    limit: pageSize || pagination.limit,
    total: pagination.total,
    pages: pagination.pages,
    pageSizes: PAGE_SIZE_OPTIONS,
    onPageChange,
    onLimitChange,
  };
}
