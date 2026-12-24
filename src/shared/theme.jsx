import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { LEGACY_THEME_STORAGE_KEY } from './legacyMigration.js';

const STORAGE_KEY = 'tylo-one-theme';
const LEGACY_STORAGE_KEY = LEGACY_THEME_STORAGE_KEY;
const THEME_META_COLORS = {
  light: '#2457C5',
  dark: '#090D16',
};

export function applyThemeToDocument(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLORS[theme] || THEME_META_COLORS.light);
  }
}

/** Persist and apply theme (usable outside React context, e.g. after login boot). */
export function persistTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  applyThemeToDocument(value);
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* ignore */
  }
  return value;
}
const ThemeContext = createContext({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  setLightOnly: () => {},
});

function readStoredTheme() {
  // The saved choice comes first: public pages load light whatever the choice is.
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
  }
  try {
    let stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== 'dark' && stored !== 'light') {
      stored = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (stored === 'dark' || stored === 'light') {
        localStorage.setItem(STORAGE_KEY, stored);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    /* ignore */
  }
  return 'light';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme);
  const [lightOnly, setLightOnly] = useState(false);

  const setTheme = useCallback((next) => {
    const value = next === 'dark' ? 'dark' : 'light';
    setThemeState(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [setTheme, theme]);

  useLayoutEffect(() => {
    applyThemeToDocument(lightOnly ? 'light' : theme);
  }, [theme, lightOnly]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme, setLightOnly }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Keeps a public page light while it is open. The person's saved choice is not changed. */
export function LightOnly({ children }) {
  const { setLightOnly } = useContext(ThemeContext);
  useLayoutEffect(() => {
    setLightOnly(true);
    return () => setLightOnly(false);
  }, [setLightOnly]);
  return children;
}

export function useTheme() {
  return useContext(ThemeContext);
}
