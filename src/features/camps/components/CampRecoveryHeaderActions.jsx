import { useCampRecoveryActions } from '../CampRecoveryActionsContext.jsx';

export function CampRecoveryHeaderActions() {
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
        <button
          type="button"
          className="btn secondary btn-compact"
          disabled={busy || typeof onExport !== 'function'}
          title="Export deleted camps in the current search/date view"
          onClick={() => {
            if (typeof onExport === 'function') onExport();
          }}
        >
          {exporting ? 'Exporting…' : 'Export'}
        </button>
      </div>
    </div>
  );
}
