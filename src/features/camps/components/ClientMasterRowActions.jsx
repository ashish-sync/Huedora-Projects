import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

const MENU_WIDTH = 168;
const MENU_GAP = 6;

/**
 * Compact ⋯ menu for Client Master rows (Program Config + Clients tab) and Movement One
 * goods receipts / issues (which use archiveLabel="Delete").
 * Matches Asset inventory row actions (portal + inv-actions-* classes).
 *
 * Edit: prefer `onEdit` callback (Clients drawer); else navigate to `editTo`.
 * Optional Activate/Deactivate for company rows; Archive stays danger.
 */
export function ClientMasterRowActions({
  editTo = '',
  onEdit,
  canEdit = false,
  canToggleStatus = false,
  statusActive = true,
  onToggleStatus,
  canArchive = false,
  onArchive,
  archiveLabel = 'Archive',
  ariaLabel = 'Row actions',
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const placeMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelHeight = panelRef.current?.offsetHeight || 120;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < panelHeight + MENU_GAP && rect.top > spaceBelow;
    const top = openUp
      ? Math.max(8, rect.top - panelHeight - MENU_GAP)
      : Math.min(window.innerHeight - panelHeight - 8, rect.bottom + MENU_GAP);
    const left = Math.min(
      window.innerWidth - MENU_WIDTH - 8,
      Math.max(8, rect.right - MENU_WIDTH),
    );
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    placeMenu();
    const raf = window.requestAnimationFrame(() => placeMenu());
    const onReposition = () => placeMenu();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, placeMenu, canEdit, canToggleStatus, canArchive]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      const t = event.target;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function run(action) {
    setOpen(false);
    action?.();
  }

  function handleEdit() {
    if (typeof onEdit === 'function') {
      onEdit();
      return;
    }
    if (editTo) navigate(editTo);
  }

  if (!canEdit && !canToggleStatus && !canArchive) {
    return <span className="camps-cell-empty">—</span>;
  }

  const menu = open
    ? createPortal(
        <div
          ref={panelRef}
          className="inv-actions-panel inv-actions-panel--portal"
          role="menu"
          aria-label={ariaLabel}
          style={{ top: coords.top, left: coords.left, width: MENU_WIDTH }}
        >
          {canEdit ? (
            <button type="button" role="menuitem" onClick={() => run(handleEdit)}>
              Edit
            </button>
          ) : null}
          {canToggleStatus ? (
            <button type="button" role="menuitem" onClick={() => run(onToggleStatus)}>
              {statusActive ? 'Deactivate' : 'Activate'}
            </button>
          ) : null}
          {canArchive ? (
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={() => run(onArchive)}
            >
              {archiveLabel}
            </button>
          ) : null}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="inv-actions-menu">
      <button
        ref={triggerRef}
        type="button"
        className="inv-actions-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        title="More actions"
        onClick={() => setOpen((v) => !v)}
      >
        ⋯
      </button>
      {menu}
    </div>
  );
}
