import { DateInput } from './DateInput';
import { FILTER } from '../../../shared/labels.js';
import { getQuickDateRange, matchQuickPreset } from '../utils/dateRange';
import MasterSearchField from '../../../components/masters/MasterSearchField.jsx';
import {
  ASSIGNMENT_WORKFLOW_STATUSES,
  EXECUTION_WORKFLOW_STATUSES,
  FINANCIAL_LIST_FILTER_STATUSES,
  REQUEST_WORKFLOW_STATUSES,
} from '../constants/campWorkflowStatuses.js';

const quickPresets = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'tomorrow', label: 'Tomorrow' },
];

/** Request Stage status filter — guide vocabulary only. */
export const REQUEST_STATUS_OPTIONS = REQUEST_WORKFLOW_STATUSES.map((row) => ({
  ...row,
  ...(row.value === 'review_pending'
    ? { title: 'Default for requests created within the last 6 working hours' }
    : {}),
  ...(row.value === 'review_overdue'
    ? { title: 'Still in Review Pending for more than 6 working hours' }
    : {}),
  ...(row.value === 'information_requested'
    ? { title: 'Required camp details are incomplete' }
    : {}),
}));

const ASSIGNMENT_STATUS_OPTIONS = [...ASSIGNMENT_WORKFLOW_STATUSES];

export { ASSIGNMENT_STATUS_OPTIONS };

const EXECUTION_STATUS_OPTIONS = [...EXECUTION_WORKFLOW_STATUSES];

/** Financial Stage list filter — Cancelled by Tylo/Client or Executed. */
export const FINANCIAL_STATUS_OPTIONS = [...FINANCIAL_LIST_FILTER_STATUSES];

function statusOptionsForStage(stage) {
  if (stage === 'assignment') return ASSIGNMENT_STATUS_OPTIONS;
  if (stage === 'execution') return EXECUTION_STATUS_OPTIONS;
  if (stage === 'financial') return FINANCIAL_STATUS_OPTIONS;
  return REQUEST_STATUS_OPTIONS;
}

export function CampsFilters({
  search,
  onSearchChange,
  onSearchSubmit,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onQuickSelect,
  onClearDates,
  filterValue,
  onFilterChange,
  activeChips,
  onClearAll,
  showStatusFilter = true,
  searchPlaceholder = 'Search client, division, doctor…',
  searchLabel = 'Search camps',
  /** For lists that only hold past dates. */
  hideTomorrow = false,
  /** A list's own dropdown before the dates: { label, value, options: [{ value, label }], onChange }. */
  choice,
  workingStage = 'request',
}) {
  const activePreset = matchQuickPreset(dateFrom, dateTo);
  const statusOptions = statusOptionsForStage(workingStage);

  function handleQuickSelect(preset) {
    const range = getQuickDateRange(preset);
    onDateFromChange(range.dateFrom);
    onDateToChange(range.dateTo);
    onQuickSelect(range);
  }

  return (
    <div className="camps-filter-card">
      <div className="camps-filter-toolbar">
        <div className="camps-filter-group camps-filter-group--search">
          <MasterSearchField
            id="camps-search"
            className="camps-filter-search"
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearchSubmit()}
            aria-label={searchLabel}
          />
          <button type="button" className="btn secondary btn-compact" onClick={onSearchSubmit}>
            Search
          </button>
        </div>

        <div className="camps-filter-toolbar__filters">
          {showStatusFilter && (
            <select
              id="camps-status-filter"
              className="camps-filter-control camps-filter-status tylo-select"
              aria-label="Status"
              value={filterValue}
              onChange={(e) => onFilterChange(e.target.value)}
            >
              <option value="">{FILTER.ALL_STATUSES}</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value} title={option.title || undefined}>
                  {option.label}
                </option>
              ))}
            </select>
          )}

          {choice ? (
            <select className="camps-filter-control camps-filter-status tylo-select" aria-label={choice.label} value={choice.value} onChange={(e) => choice.onChange(e.target.value)}>
              {choice.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          ) : null}

          <div className="camps-filter-group camps-filter-group--dates" role="group" aria-label="Date filters">
            <div className="camps-filter-quick-dates" role="group" aria-label="Quick date filters">
              {quickPresets.filter(({ key }) => !(hideTomorrow && key === 'tomorrow')).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  className={`btn secondary btn-compact camps-filter-preset${activePreset === key ? ' is-active' : ''}`}
                  onClick={() => handleQuickSelect(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="camps-filter-date-range">
              <DateInput
                id="camps-date-from"
                hideLabel
                aria-label="Camps from date"
                className="camps-filter-date-field"
                value={dateFrom}
                onChange={onDateFromChange}
              />
              <span className="camps-filter-date-sep" aria-hidden="true">to</span>
              <DateInput
                id="camps-date-to"
                hideLabel
                aria-label="Camps to date"
                className="camps-filter-date-field"
                value={dateTo}
                onChange={onDateToChange}
              />
            </div>
            {(dateFrom || dateTo) && (
              <button type="button" className="btn secondary btn-compact" onClick={onClearDates}>
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="camps-filter-chips camps-filter-chips--row">
          {activeChips.map((chip) => (
            <span key={chip.key} className="filter-chip">
              {chip.label}
              {chip.onRemove && (
                <button type="button" aria-label={`Remove ${chip.label} filter`} onClick={chip.onRemove}>
                  ×
                </button>
              )}
            </span>
          ))}
          <button type="button" className="btn secondary btn-compact" onClick={onClearAll}>
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
