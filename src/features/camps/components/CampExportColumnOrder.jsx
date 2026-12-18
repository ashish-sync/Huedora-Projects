import { useRef, useState } from 'react';
import { moveItem } from '../utils/exportColumnOrder.js';

/**
 * Header sequence for Advanced export: drag rows by the handle, or use the ↑ ↓ buttons
 * (Alt + ↑ / ↓ also works on a focused row). The list order is the file's column order.
 */
export function CampExportColumnOrder({ columns, labelFor, sectionFor, onChange, onRemove, onReset, canReset }) {
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef(null);

  function move(from, to, { focus = false } = {}) {
    if (to < 0 || to >= columns.length || from === to) return;
    onChange(moveItem(columns, from, to));
    setAnnouncement(`${labelFor(columns[from])} moved to position ${to + 1} of ${columns.length}`);
    if (focus) {
      // Keep keyboard focus on the moved row after it re-renders
      window.requestAnimationFrame(() => {
        listRef.current?.querySelectorAll('[data-order-row]')[to]?.focus();
      });
    }
  }

  /** Row index under the pointer (works for mouse, touch and pen). */
  function indexAt(clientY) {
    const rows = [...(listRef.current?.querySelectorAll('[data-order-row]') || [])];
    for (let i = 0; i < rows.length; i += 1) {
      const rect = rows[i].getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return i;
    }
    return Math.max(0, rows.length - 1);
  }

  function onHandlePointerDown(event, index) {
    if (event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* pointer already released */
    }
    setDragIndex(index);
    setOverIndex(index);
  }

  function onHandlePointerMove(event) {
    if (dragIndex == null) return;
    const next = indexAt(event.clientY);
    if (next !== overIndex) setOverIndex(next);
  }

  function onHandlePointerUp(event) {
    if (dragIndex == null) return;
    const target = indexAt(event.clientY);
    if (target !== dragIndex) move(dragIndex, target);
    setDragIndex(null);
    setOverIndex(null);
  }

  return (
    <aside className="camp-export-order-pane" aria-label="Column order">
      <div className="camp-export-order-head">
        <div className="camp-export-order-title">
          <strong>Column order</strong>
          <button type="button" className="btn secondary btn-compact" onClick={onReset} disabled={!canReset}>
            Reset order
          </button>
        </div>
        <span className="camp-export-order-sub">Drag or use the arrows. This is the header sequence in the file.</span>
      </div>
      {columns.length === 0 ? (
        <p className="camp-export-order-empty">Tick columns on the left to add them here.</p>
      ) : (
        <ol className="camp-export-order-list" ref={listRef}>
          {columns.map((key, index) => {
            const label = labelFor(key);
            return (
              <li
                key={key}
                data-order-row
                tabIndex={0}
                className={`camp-export-order-row${dragIndex === index ? ' is-dragging' : ''}${
                  overIndex === index && dragIndex !== index ? ' is-over' : ''
                }`}
                aria-label={`${index + 1}. ${label}`}
                onKeyDown={(event) => {
                  if (!event.altKey) return;
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    move(index, index - 1, { focus: true });
                  } else if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    move(index, index + 1, { focus: true });
                  }
                }}
              >
                <span
                  className="camp-export-order-handle"
                  title="Drag to reorder"
                  aria-hidden="true"
                  onPointerDown={(event) => onHandlePointerDown(event, index)}
                  onPointerMove={onHandlePointerMove}
                  onPointerUp={onHandlePointerUp}
                  onPointerCancel={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                >
                  ⋮⋮
                </span>
                <span className="camp-export-order-num">{index + 1}</span>
                <span className="camp-export-order-label">
                  <span className="camp-export-order-name" title={label}>{label}</span>
                  {sectionFor(key) ? <span className="camp-export-order-section">{sectionFor(key)}</span> : null}
                </span>
                <span className="camp-export-order-actions">
                  <button
                    type="button"
                    className="camp-export-order-btn"
                    onClick={() => move(index, index - 1)}
                    disabled={index === 0}
                    aria-label={`Move ${label} up`}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="camp-export-order-btn"
                    onClick={() => move(index, index + 1)}
                    disabled={index === columns.length - 1}
                    aria-label={`Move ${label} down`}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="camp-export-order-btn"
                    onClick={() => onRemove(key)}
                    aria-label={`Remove ${label}`}
                    title="Remove column"
                  >
                    ×
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="camp-export-sr-only" aria-live="polite">{announcement}</p>
    </aside>
  );
}
