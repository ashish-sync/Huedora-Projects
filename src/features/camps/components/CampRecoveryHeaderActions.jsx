import { useCampRecoveryActions } from '../CampRecoveryActionsContext.jsx';

/** Top-right buttons of a Camp One list. `exportOnly` is for lists with nothing to restore. */
export function CampRecoveryHeaderActions({ exportOnly = false }) {
  const {
    selectedCount,
    exporting,
    loading,
    onExport,
    onRestore,
  } = useCampRecoveryActions();

  const hasSelection = selectedCount > 0;
  const busy = Boolean(exporting || loading);

  return (
    <div className="inv-header-actions camp-header-toolbar">
      <div className="camp-export-actions">
        {exportOnly ? null : (
          <button
            type="button"
            className={`btn btn-compact${hasSelection ? '' : ' secondary'}`}
            disabled={!hasSelection || busy || typeof onRestore !== 'function'}
            aria-disabled={!hasSelection || busy || typeof onRestore !== 'function'}
            title={hasSelection ? `Restore ${selectedCount} selected camp${selectedCount === 1 ? '' : 's'}` : 'Select camps to restore'}
            onClick={() => {
              if (hasSelection && typeof onRestore === 'function') onRestore();
            }}
          >
            {hasSelection ? `Restore (${selectedCount})` : 'Restore'}
          </button>
        )}
        <button
          type="button"
          className="btn secondary btn-compact"
          disabled={busy || typeof onExport !== 'function'}
          title={hasSelection ? 'Export the ticked rows' : 'Export everything in the current search and dates'}
          onClick={() => {
            if (typeof onExport === 'function') onExport();
          }}
        >
          {exporting ? 'Exporting…' : hasSelection ? `Export (${selectedCount})` : 'Export'}
        </button>
      </div>
    </div>
  );
}
