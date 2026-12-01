import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const CampRecoveryActionsContext = createContext(null);

const EMPTY_ACTIONS = Object.freeze({
  selectedCount: 0,
  exporting: false,
  loading: false,
  onExport: null,
  onRestore: null,
});

export function CampRecoveryActionsProvider({ children }) {
  const [actions, setActionsState] = useState(EMPTY_ACTIONS);

  const setRecoveryActions = useCallback((next) => {
    setActionsState(next && typeof next === 'object' ? { ...EMPTY_ACTIONS, ...next } : EMPTY_ACTIONS);
  }, []);

  const clearRecoveryActions = useCallback(() => {
    setActionsState(EMPTY_ACTIONS);
  }, []);

  const value = useMemo(
    () => ({
      ...actions,
      setRecoveryActions,
      clearRecoveryActions,
    }),
    [actions, setRecoveryActions, clearRecoveryActions],
  );

  return (
    <CampRecoveryActionsContext.Provider value={value}>
      {children}
    </CampRecoveryActionsContext.Provider>
  );
}

export function useCampRecoveryActions() {
  const ctx = useContext(CampRecoveryActionsContext);
  if (!ctx) {
    throw new Error('useCampRecoveryActions must be used within CampRecoveryActionsProvider');
  }
  return ctx;
}
