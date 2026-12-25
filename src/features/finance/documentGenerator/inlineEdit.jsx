import { createContext, useContext, useState } from 'react';
import { formatInr, inrTypingValue, parseInrAmount } from '../invoiceGenerator/invoiceCalculations.js';

/**
 * The printed label beside a field. Rows wrap their children in it, so the box inside is announced
 * by that label without every caller repeating it.
 */
export const InlineLabelContext = createContext('');

/** Inline field primitives — Zoho/Tally-style click-to-edit on the document */

export function clampTextLines(text, maxLines) {
  if (!maxLines || maxLines < 1) return text ?? '';
  const parts = String(text ?? '').split('\n');
  if (parts.length <= maxLines) return String(text ?? '');
  return parts.slice(0, maxLines).join('\n');
}

import { StdDateInput, StdTimeInput } from '../../../components/ui/StdDateTimeInputs.jsx';

export function InlineField({
  value,
  onChange,
  placeholder = 'Click to add…',
  className = '',
  type = 'text',
  mono = false,
  'aria-label': ariaLabel,
}) {
  const rowLabel = useContext(InlineLabelContext);
  const name = ariaLabel || rowLabel || undefined;
  const inlineClass = `ei-inline${mono ? ' ei-inline--mono' : ''} ${className}`.trim();
  // Dates/times always render in the Tylo One standard (DD-MM-YYYY, hh:mm AM/PM).
  if (type === 'date' || type === 'time') {
    const Comp = type === 'date' ? StdDateInput : StdTimeInput;
    return <Comp aria-label={name} className={inlineClass} value={value ?? ''} onChange={(e) => onChange?.(e.target.value)} />;
  }
  return (
    <input
      type={type}
      aria-label={name}
      className={`ei-inline${mono ? ' ei-inline--mono' : ''} ${className}`.trim()}
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
    />
  );
}

/**
 * @param {object} props
 * @param {number} [props.maxLines] — hard cap on newline count (paste + typing)
 * @param {boolean} [props.shiftEnterNewline] — Enter alone does nothing; Shift+Enter inserts a line break
 */
export function InlineTextarea({
  value,
  onChange,
  placeholder = 'Click to add…',
  className = '',
  rows = 2,
  maxLines,
  shiftEnterNewline = false,
  'aria-label': ariaLabel,
}) {
  const rowLabel = useContext(InlineLabelContext);
  const name = ariaLabel || rowLabel || undefined;
  return (
    <textarea
      aria-label={name}
      className={`ei-inline ei-inline--area ${className}`.trim()}
      value={value ?? ''}
      onChange={(e) => onChange?.(clampTextLines(e.target.value, maxLines))}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        if (shiftEnterNewline) {
          if (!e.shiftKey) {
            e.preventDefault();
            return;
          }
          const lineCount = String(value ?? '').split('\n').length;
          if (maxLines && lineCount >= maxLines) e.preventDefault();
          return;
        }
        if (maxLines) {
          const lineCount = String(value ?? '').split('\n').length;
          if (lineCount >= maxLines) e.preventDefault();
        }
      }}
      placeholder={placeholder}
      rows={rows}
    />
  );
}

export function InlineAddChip({ label, onClick }) {
  return (
    <button type="button" className="ei-add-chip" onClick={onClick}>
      <span className="ei-add-chip-icon" aria-hidden="true">+</span>
      {label}
    </button>
  );
}

export function InlineTableInput({
  value,
  onChange,
  placeholder,
  className = '',
  align = 'left',
  format,
  'aria-label': ariaLabel,
}) {
  const rowLabel = useContext(InlineLabelContext);
  const name = ariaLabel || rowLabel || undefined;
  const [focused, setFocused] = useState(false);
  const isInr = format === 'inr';
  const display = isInr
    ? (focused
      ? inrTypingValue(value)
      : (value === '' || value == null ? '' : formatInr(value)))
    : (value ?? '');

  return (
    <input
      aria-label={name}
      className={`ei-inline ei-inline--cell ei-inline--${align} ${className}`.trim()}
      value={display}
      inputMode={isInr ? 'decimal' : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        if (!isInr) {
          onChange?.(e.target.value);
          return;
        }
        const typed = inrTypingValue(e.target.value);
        const parsed = parseInrAmount(typed);
        onChange?.(parsed === '' ? '' : parsed);
      }}
      placeholder={placeholder}
    />
  );
}
