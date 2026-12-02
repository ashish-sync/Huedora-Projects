import { useEffect, useMemo, useRef, useState } from 'react';
import { bindAutofillBlock } from '../../../shared/suppressBrowserAutofill.js';
import { campApi } from '../campOpsApi.js';
import { useSearchDropdownKeyboard } from '../hooks/useSearchDropdownKeyboard';

const EMPTY_ARRAY = Object.freeze([]);

function productIdKey(value) {
  return String(value || '').trim();
}

function productLabel(product) {
  const name = String(product?.name || product?.itemName || '').trim();
  const unit = String(product?.unit || '').trim();
  if (name && unit) return `${name} · ${unit}`;
  return name || 'Consumable';
}

/**
 * Multi-select typeahead for Product Master consumables.
 * Same interaction pattern as Assigned User Login Emails.
 * Payload stays [{ productId, itemName, unit, uomId }, ...].
 */
export function ClientMasterConsumablesField({
  value = EMPTY_ARRAY,
  onChange,
  disabled = false,
  error = '',
}) {
  const selected = Array.isArray(value) ? value : EMPTY_ARRAY;
  const selectedIds = useMemo(
    () => new Set(selected.map((item) => productIdKey(item.productId))),
    [selected],
  );

  const [options, setOptions] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const suppressOpenRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await campApi.consumableOptions();
        if (!active) return;
        setOptions(res.data?.data || []);
        setOptionsError('');
      } catch (err) {
        if (active) setOptionsError(err.message || 'Could not load consumables');
      } finally {
        if (active) setOptionsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function closeDropdown() {
    suppressOpenRef.current = true;
    setOpen(false);
    window.setTimeout(() => {
      suppressOpenRef.current = false;
    }, 200);
  }

  function openDropdown() {
    if (!suppressOpenRef.current && !disabled) setOpen(true);
  }

  function addProduct(product) {
    const id = productIdKey(product?.id);
    if (!id || selectedIds.has(id)) {
      setQuery('');
      closeDropdown();
      return;
    }
    onChange?.([
      ...selected,
      {
        productId: id,
        itemName: String(product.name || '').trim(),
        unit: product.unit || '',
        uomId: product.uomId || '',
      },
    ]);
    setQuery('');
    closeDropdown();
  }

  function removeProduct(productId) {
    const key = productIdKey(productId);
    onChange?.(selected.filter((item) => productIdKey(item.productId) !== key));
  }

  const suggestions = useMemo(() => {
    const needle = String(query || '').trim().toLowerCase();
    const available = options.filter((product) => !selectedIds.has(productIdKey(product.id)));
    if (!needle) return available.slice(0, 15);
    return available
      .filter((product) => {
        const name = String(product.name || '').toLowerCase();
        const unit = String(product.unit || '').toLowerCase();
        return name.includes(needle) || unit.includes(needle);
      })
      .slice(0, 15);
  }, [options, query, selectedIds]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        closeDropdown();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const {
    setItemRef,
    getItemClassName,
    handleKeyDown,
  } = useSearchDropdownKeyboard({
    open: open && !optionsLoading && suggestions.length > 0,
    itemCount: suggestions.length,
    onSelectIndex: (index) => addProduct(suggestions[index]),
    onClose: closeDropdown,
    onOpen: openDropdown,
    resetDeps: [query, suggestions.length, optionsLoading],
  });

  const showDropdown = open && !optionsLoading && !optionsError && options.length > 0;
  const fieldError = error || optionsError;

  return (
    <div className="client-master-consumables-field">
      <span className="client-master-field-label">Mapped Consumables</span>
      <div className="assigned-user-picker client-master-consumables-picker" ref={wrapperRef}>
        {selected.length > 0 && (
          <div className="assigned-user-picker-chips" aria-label="Mapped consumables">
            {selected.map((item) => {
              const label = productLabel(item);
              const shortLabel = String(item.itemName || label).trim() || label;
              return (
                <span
                  key={productIdKey(item.productId)}
                  className="filter-chip assigned-user-picker-chip"
                  title={label}
                >
                  {shortLabel}
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={() => removeProduct(item.productId)}
                    >
                      ×
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}

        <div className="client-search-field tylo-combobox-field">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              openDropdown();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Backspace' && !query && selected.length) {
                removeProduct(selected[selected.length - 1].productId);
                return;
              }
              handleKeyDown(event);
            }}
            placeholder={
              optionsLoading
                ? 'Loading consumables…'
                : !options.length
                  ? 'No consumables in Product Master'
                  : selected.length
                    ? 'Add another consumable…'
                    : 'Type to select a consumable'
            }
            disabled={disabled || optionsLoading || !options.length}
            {...bindAutofillBlock({
              onFocus: openDropdown,
            })}
            role="combobox"
            aria-expanded={showDropdown}
            aria-autocomplete="list"
            aria-label="Search consumables"
            title="Search by consumable name"
            className={fieldError ? 'input-invalid' : ''}
          />
          <span className="tylo-dropdown-chevron tylo-combobox-chevron" aria-hidden="true" />
          {showDropdown && (
            <div className="client-search-dropdown" role="listbox">
              {suggestions.length === 0 ? (
                <div className="client-search-item muted">
                  {String(query || '').trim()
                    ? 'No matching consumables'
                    : 'All consumables mapped'}
                </div>
              ) : (
                suggestions.map((product, index) => (
                  <button
                    key={product.id}
                    ref={(node) => setItemRef(index, node)}
                    type="button"
                    role="option"
                    className={getItemClassName(index)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addProduct(product)}
                  >
                    <strong>{product.name}</strong>
                    <span>{product.unit ? `Unit · ${product.unit}` : 'Consumable'}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
      {fieldError ? <p className="meta-text camp-consumables-used-error">{fieldError}</p> : null}
    </div>
  );
}