/**
 * Drop-in replacements for native <input type="date|time|datetime-local">.
 *
 * Native pickers display in the browser's locale (often MM/DD/YYYY or 24-hour).
 * These wrappers take the same props as a plain <input> — value, onChange(event),
 * className, required, disabled, min, max, id, name, aria-label — but always show
 * the Tylo One standard: DD-MM-YYYY and hh:mm AM/PM.
 *
 * Values stay in the native formats (YYYY-MM-DD, HH:mm, YYYY-MM-DDTHH:mm), so
 * existing state, APIs and storage are unchanged.
 */
import { DateInput } from './DateInput.jsx';
import { TimeInput } from './TimeInput.jsx';

/** Mimic the bits of a change event callers read (e.target.value). */
function changeEvent(value, name) {
  const target = { value, name };
  return { target, currentTarget: target, preventDefault() {}, stopPropagation() {} };
}

export function StdDateInput({
  value = '',
  onChange,
  className = '',
  id,
  name,
  min,
  max,
  required = false,
  disabled = false,
  readOnly = false,
  placeholder,
  title,
  'aria-label': ariaLabel,
}) {
  return (
    <DateInput
      title={title}
      id={id}
      name={name}
      value={value || ''}
      min={min || undefined}
      max={max || undefined}
      required={required}
      disabled={disabled || readOnly}
      hideLabel
      inputClassName={className}
      placeholder={placeholder || 'dd - mm - yyyy'}
      aria-label={ariaLabel || 'Date'}
      onChange={(next) => onChange?.(changeEvent(next || '', name))}
    />
  );
}

export function StdTimeInput({
  value = '',
  onChange,
  className = '',
  id,
  name,
  required = false,
  disabled = false,
  readOnly = false,
  'aria-label': ariaLabel,
}) {
  return (
    <TimeInput
      id={id}
      name={name}
      value={value || ''}
      required={required}
      disabled={disabled || readOnly}
      hideLabel
      className={className}
      aria-label={ariaLabel || 'Time'}
      onChange={(next) => onChange?.(changeEvent(next || '', name))}
    />
  );
}

/** Split / join native datetime-local values ("YYYY-MM-DDTHH:mm"). */
export function splitDateTimeLocal(value) {
  const text = String(value || '');
  const [date = '', time = ''] = text.split('T');
  return { date: date.slice(0, 10), time: time.slice(0, 5) };
}

export function joinDateTimeLocal(date, time) {
  if (!date) return '';
  return `${date}T${time || '00:00'}`;
}

export function StdDateTimeInput({
  value = '',
  onChange,
  className = '',
  id,
  name,
  min,
  max,
  required = false,
  disabled = false,
  readOnly = false,
  'aria-label': ariaLabel,
}) {
  const { date, time } = splitDateTimeLocal(value);
  const minDate = min ? splitDateTimeLocal(min).date : undefined;
  const maxDate = max ? splitDateTimeLocal(max).date : undefined;
  const emit = (nextDate, nextTime) => onChange?.(changeEvent(joinDateTimeLocal(nextDate, nextTime), name));
  return (
    <div className={`std-datetime-input ${className}`.trim()} style={{ display: 'flex', gap: '0.5rem' }}>
      <StdDateInput
        id={id}
        name={name}
        value={date}
        min={minDate}
        max={maxDate}
        required={required}
        disabled={disabled || readOnly}
        aria-label={ariaLabel ? `${ariaLabel} date` : 'Date'}
        onChange={(e) => emit(e.target.value, time)}
      />
      <StdTimeInput
        value={time}
        required={required}
        disabled={disabled || readOnly || !date}
        aria-label={ariaLabel ? `${ariaLabel} time` : 'Time'}
        onChange={(e) => emit(date, e.target.value)}
      />
    </div>
  );
}
