import { useEffect } from 'react';
import { DEFAULT_ZEN_SHORTCUT } from '../types/zenTypes.js';

/**
 * Returns true if the target element accepts typed text (where global shortcuts must not fire).
 * @param {EventTarget | null} target
 */
export function isEditableElement(target) {
  if (!target || typeof target !== 'object') return false;
  const el = /** @type {HTMLElement} */ (target);
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function') {
    const editable = el.getAttribute('contenteditable');
    if (editable === '' || editable === 'true' || editable === 'plaintext-only') {
      return true;
    }
  }
  if (typeof el.closest === 'function') {
    if (el.closest('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')) {
      return true;
    }
  }
  return false;
}

/**
 * Global keyboard shortcut listener (`Alt + Z` by default) to toggle Zen.
 * Guarded against typing in inputs, textareas, selects, content-editable nodes, and IME composition.
 */
export function useZenShortcut({
  enabled = true,
  shortcut = DEFAULT_ZEN_SHORTCUT,
  onToggle,
}) {
  useEffect(() => {
    if (!enabled || typeof onToggle !== 'function') return undefined;

    const targetKey = String(shortcut?.key || 'z').toLowerCase();
    const expectAlt = Boolean(shortcut?.altKey ?? true);
    const expectCtrl = Boolean(shortcut?.ctrlKey ?? false);
    const expectShift = Boolean(shortcut?.shiftKey ?? false);
    const expectMeta = Boolean(shortcut?.metaKey ?? false);

    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      // Inside Zen's own drawer (e.g. its composer) the shortcut still toggles Zen closed
      const insideZen = Boolean(event.target?.closest?.('.zen-drawer'));
      if (!insideZen && (isEditableElement(event.target) || isEditableElement(document.activeElement))) return;

      const keyMatch =
        String(event.key || '').toLowerCase() === targetKey ||
        String(event.code || '').toLowerCase() === `key${targetKey}`;
      if (!keyMatch) return;

      if (
        Boolean(event.altKey) !== expectAlt ||
        Boolean(event.ctrlKey) !== expectCtrl ||
        Boolean(event.shiftKey) !== expectShift ||
        Boolean(event.metaKey) !== expectMeta
      ) {
        return;
      }

      event.preventDefault();
      onToggle();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, shortcut, onToggle]);
}
