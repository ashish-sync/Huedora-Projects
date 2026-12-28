import { X } from 'lucide-react';
import DateInput from './DateInput.jsx';

/**
 * One-line date range: from, "To", to, Apply and a clear button.
 * Set `--range-h` on a parent to match the height of the controls beside it.
 */
export default function CompactDateRange({
  from = '',
  to = '',
  onFromChange,
  onToChange,
  onApply,
  onClear,
  label = 'Date range',
  fromLabel = 'From date',
  toLabel = 'To date',
  name = 'date range',
  clearTitle = 'Reset dates',
  className = '',
}) {
  return (
    <div className={`compact-range${className ? ` ${className}` : ''}`} role="group" aria-label={label}>
      <div className="compact-range__dates">
        <DateInput hideLabel aria-label={fromLabel} value={from} max={to || undefined} onChange={onFromChange} />
        <span className="compact-range__to">To</span>
        <DateInput hideLabel aria-label={toLabel} value={to} min={from || undefined} onChange={onToChange} />
      </div>
      <div className="compact-range__actions">
        <button type="button" className="compact-range__apply" onClick={onApply} disabled={!from || !to} aria-label={`Apply ${name}`}>
          Apply
        </button>
        <button type="button" className="compact-range__clear" onClick={onClear} aria-label={`Reset ${name}`} title={clearTitle}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
