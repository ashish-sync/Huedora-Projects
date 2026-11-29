import DateInput from './DateInput.jsx';

/**
 * Standard date-range filter: calendar From/To + mandatory Submit and Clear.
 */
export default function DateRangeFilter({
  from = '',
  to = '',
  fromLabel = 'From',
  toLabel = 'To',
  onFromChange,
  onToChange,
  onSubmit,
  onClear,
  onExport,
  submitting = false,
  exporting = false,
  submitLabel = 'Submit',
  clearLabel = 'Clear',
  exportLabel = 'Export',
  disabled = false,
  hideDates = false,
  className = '',
  children,
  hint,
}) {
  const handleSubmit = (e) => {
    e?.preventDefault?.();
    onSubmit?.(e);
  };

  const handleClear = (e) => {
    e?.preventDefault?.();
    onClear?.(e);
  };

  const handleExport = (e) => {
    e?.preventDefault?.();
    onExport?.(e);
  };

  const busy = Boolean(disabled || submitting || exporting);

  return (
    <form
      className={`date-range-filter${className ? ` ${className}` : ''}`}
      aria-label={hideDates ? 'Filters' : 'Date range filter'}
      onSubmit={handleSubmit}
    >
      <div className="date-range-filter-fields">
        {!hideDates ? (
          <>
            <label className="date-range-filter-field">
              <span>{fromLabel}</span>
              <DateInput
                hideLabel
                aria-label="From date"
                value={from}
                max={to || undefined}
                disabled={busy}
                onChange={onFromChange}
              />
            </label>
            <label className="date-range-filter-field">
              <span>{toLabel}</span>
              <DateInput
                hideLabel
                aria-label="To date"
                value={to}
                min={from || undefined}
                disabled={busy}
                onChange={onToChange}
              />
            </label>
          </>
        ) : null}
        {children}
        <div className="date-range-filter-actions">
          <button className="btn" type="submit" disabled={busy}>
            {submitting ? 'Loading…' : submitLabel}
          </button>
          <button
            className="btn secondary"
            type="button"
            disabled={busy}
            onClick={handleClear}
          >
            {clearLabel}
          </button>
          {typeof onExport === 'function' ? (
            <button
              className="btn secondary"
              type="button"
              disabled={busy}
              onClick={handleExport}
            >
              {exporting ? 'Exporting…' : exportLabel}
            </button>
          ) : null}
        </div>
        {hint ? <p className="muted date-range-filter-hint">{hint}</p> : null}
      </div>
    </form>
  );
}
