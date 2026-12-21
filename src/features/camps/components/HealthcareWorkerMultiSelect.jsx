import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import FieldError from '../../../components/ui/FieldError.jsx';
import { normalizeHealthcareWorkers } from '../utils/healthcareWorkers.js';

const MAX_VISIBLE_CHIPS = 2;

function optionKey(value) {
  return String(value || '').trim().toLowerCase();
}

function sameSelection(a, b) {
  const left = normalizeHealthcareWorkers(a);
  const right = normalizeHealthcareWorkers(b);
  if (left.length !== right.length) return false;
  const rightKeys = new Set(right.map(optionKey));
  return left.every((item) => rightKeys.has(optionKey(item)));
}

function Chevron({ open }) {
  return (
    <svg
      className={`hcw-multi-select__chevron${open ? ' is-open' : ''}`}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.2 5.2 7 9l3.8-3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <circle cx="6.2" cy="6.2" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9.3 9.3 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Healthcare Worker multi-select — chip trigger + searchable checkbox panel
 * (Contact Directory Profession / Role options).
 */
export function HealthcareWorkerMultiSelect({
  id,
  label = 'Healthcare Worker',
  options = [],
  value = [],
  onChange,
  disabled = false,
  required = false,
  error = '',
  placeholder = 'Select profession / role…',
  searchPlaceholder = 'Search roles...',
  emptyMessage = 'No matching roles',
  maxVisibleChips = MAX_VISIBLE_CHIPS,
  /** When true, a click outside the panel applies the draft (section Save) instead of discarding it. */
  applyOnOutsideClick = false,
}) {
  const autoId = useId();
  const fieldId = id || `hcw-multi-${autoId}`;
  const listId = `${fieldId}-listbox`;
  const searchId = `${fieldId}-search`;
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);

  const selected = useMemo(() => normalizeHealthcareWorkers(value), [value]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selected);
  const [query, setQuery] = useState('');
  const [panelStyle, setPanelStyle] = useState(null);

  const optionList = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const option of [...options, ...selected, ...draft]) {
      const labelText = String(option || '').trim();
      if (!labelText) continue;
      const key = optionKey(labelText);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(labelText);
    }
    return out;
  }, [options, selected, draft]);

  const filteredOptions = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return optionList;
    return optionList.filter((option) => option.toLowerCase().includes(q));
  }, [optionList, query]);

  const draftKeys = useMemo(() => new Set(draft.map(optionKey)), [draft]);
  const selectedCount = draft.length;
  const visibleSelectedCount = filteredOptions.filter((option) => draftKeys.has(optionKey(option))).length;
  const allFilteredSelected =
    filteredOptions.length > 0 && visibleSelectedCount === filteredOptions.length;
  const someFilteredSelected = visibleSelectedCount > 0 && !allFilteredSelected;

  const visibleChips = selected.slice(0, Math.max(0, maxVisibleChips));
  const overflowCount = Math.max(0, selected.length - visibleChips.length);

  const positionPanel = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 280);
    const left = Math.min(rect.left, window.innerWidth - width - 8);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 320 && rect.top > spaceBelow;
    setPanelStyle({
      position: 'fixed',
      top: placeAbove ? undefined : rect.bottom + 6,
      bottom: placeAbove ? window.innerHeight - rect.top + 6 : undefined,
      left: Math.max(8, left),
      width,
      zIndex: 1400,
    });
  }, []);

  const openPanel = useCallback(() => {
    if (disabled) return;
    setDraft(selected);
    setQuery('');
    setOpen(true);
  }, [disabled, selected]);

  const closeWithoutCommit = useCallback(() => {
    setOpen(false);
    setQuery('');
    setDraft(selected);
  }, [selected]);

  const commitAndClose = useCallback(() => {
    const next = normalizeHealthcareWorkers(draft);
    if (!sameSelection(next, selected)) {
      onChange?.(next);
    }
    setOpen(false);
    setQuery('');
  }, [draft, onChange, selected]);

  useEffect(() => {
    if (!open) return undefined;
    positionPanel();
    const onReposition = () => positionPanel();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
      window.clearTimeout(focusTimer);
    };
  }, [open, positionPanel]);

  // Pressing Save without Done first must keep the ticks. Cancel and Escape still drop them.
  const leave = applyOnOutsideClick ? commitAndClose : closeWithoutCommit;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (rootRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      leave();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeWithoutCommit();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeWithoutCommit, leave]);

  const toggleOption = (option) => {
    const key = optionKey(option);
    setDraft((prev) => {
      const current = normalizeHealthcareWorkers(prev);
      if (current.some((item) => optionKey(item) === key)) {
        return current.filter((item) => optionKey(item) !== key);
      }
      return [...current, option];
    });
  };

  const removeCommitted = (option, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    if (disabled) return;
    const key = optionKey(option);
    const next = selected.filter((item) => optionKey(item) !== key);
    onChange?.(next);
    if (open) {
      setDraft((prev) => prev.filter((item) => optionKey(item) !== key));
    }
  };

  const handleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredKeys = new Set(filteredOptions.map(optionKey));
      setDraft((prev) => prev.filter((item) => !filteredKeys.has(optionKey(item))));
      return;
    }
    setDraft((prev) => {
      const next = [...normalizeHealthcareWorkers(prev)];
      const seen = new Set(next.map(optionKey));
      for (const option of filteredOptions) {
        const key = optionKey(option);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push(option);
      }
      return next;
    });
  };

  const panel =
    open && panelStyle && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={panelRef}
            className="hcw-multi-select__panel"
            style={panelStyle}
            role="dialog"
            aria-label={label}
          >
            <div className="hcw-multi-select__search">
              <span className="hcw-multi-select__search-icon">
                <SearchIcon />
              </span>
              <input
                ref={searchRef}
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                autoComplete="off"
              />
            </div>

            <div className="hcw-multi-select__bulk">
              <label className="hcw-multi-select__bulk-select-all">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  ref={(node) => {
                    if (node) node.indeterminate = someFilteredSelected;
                  }}
                  onChange={handleSelectAllFiltered}
                  disabled={!filteredOptions.length}
                />
                <span>Select All</span>
              </label>
              <button
                type="button"
                className="hcw-multi-select__clear"
                onClick={() => setDraft([])}
                disabled={!draft.length}
              >
                Clear All
              </button>
            </div>

            <ul className="hcw-multi-select__options" id={listId} role="listbox" aria-multiselectable="true">
              {filteredOptions.length ? (
                filteredOptions.map((option) => {
                  const checked = draftKeys.has(optionKey(option));
                  return (
                    <li key={option}>
                      <label
                        className={`hcw-multi-select__option${checked ? ' is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOption(option)}
                        />
                        <span>{option}</span>
                      </label>
                    </li>
                  );
                })
              ) : (
                <li className="hcw-multi-select__empty">{emptyMessage}</li>
              )}
            </ul>

            <div className="hcw-multi-select__footer">
              <span className="hcw-multi-select__count">
                {selectedCount} selected
              </span>
              <div className="hcw-multi-select__footer-actions">
                <button type="button" className="btn secondary btn-compact" onClick={closeWithoutCommit}>
                  Cancel
                </button>
                <button type="button" className="btn btn-compact" onClick={commitAndClose}>
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      ref={rootRef}
      className={`hcw-multi-select${error ? ' is-invalid' : ''}${disabled ? ' is-disabled' : ''}${
        open ? ' is-open' : ''
      }`}
    >
      <label className="hcw-multi-select__label" htmlFor={fieldId}>
        <span>
          {label}
          {required ? <span className="hcw-multi-select__required" aria-hidden="true"> *</span> : null}
        </span>
      </label>

      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        className="hcw-multi-select__trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={Boolean(error) || undefined}
        aria-required={required || undefined}
        onClick={() => (open ? leave() : openPanel())}
      >
        <span className="hcw-multi-select__chips">
          {selected.length === 0 ? (
            <span className="hcw-multi-select__placeholder">{placeholder}</span>
          ) : (
            <>
              {visibleChips.map((chip) => (
                <span key={chip} className="hcw-multi-select__chip">
                  <span className="hcw-multi-select__chip-label">{chip}</span>
                  <span
                    role="button"
                    tabIndex={disabled ? -1 : 0}
                    className="hcw-multi-select__chip-remove"
                    aria-label={`Remove ${chip}`}
                    onClick={(event) => removeCommitted(chip, event)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        removeCommitted(chip, event);
                      }
                    }}
                  >
                    ×
                  </span>
                </span>
              ))}
              {overflowCount > 0 ? (
                <span className="hcw-multi-select__chip hcw-multi-select__chip--more">
                  +{overflowCount} more
                </span>
              ) : null}
            </>
          )}
        </span>
        <Chevron open={open} />
      </button>

      <FieldError message={error} />
      {panel}
    </div>
  );
}

export default HealthcareWorkerMultiSelect;
