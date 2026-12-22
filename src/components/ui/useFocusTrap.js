import { useEffect } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const FIELD = 'input:not([disabled]):not([type="hidden"]):not([readonly]), select:not([disabled]), textarea:not([disabled]):not([readonly])';

// jsdom (tests) has no layout, so every element there counts as shown
const NO_LAYOUT = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
const visible = (el) =>
  !el.closest('[hidden], [aria-hidden="true"]') && (NO_LAYOUT || el.getClientRects().length > 0);

function isTouch() {
  try {
    return window.matchMedia?.('(pointer: coarse)').matches === true;
  } catch {
    return false;
  }
}

/** Where focus goes when the panel opens: a marked field, else the first field, else the first control, else the panel. */
export function pickInitialFocus(panel, { preferField = true } = {}) {
  if (!panel) return null;
  const marked = panel.querySelector('[autofocus], [data-autofocus]');
  if (marked) return marked;
  if (preferField) {
    const field = [...panel.querySelectorAll(FIELD)].find(visible);
    if (field) return field;
  }
  return [...panel.querySelectorAll(FOCUSABLE)].find(visible) || panel;
}

/**
 * Keyboard focus for a dialog or drawer: moves focus into the panel when it opens, keeps Tab inside it,
 * and puts focus back where it was when it closes. On touch screens the panel itself is focused, so the
 * on-screen keyboard does not open by itself. Give the panel `tabIndex={-1}`.
 *
 * @param {{ current: HTMLElement | null }} panelRef
 * @param {boolean} open
 * @param {{ preferField?: boolean }} [options] preferField false starts on the first control (for confirmations)
 */
export default function useFocusTrap(panelRef, open, { preferField = true } = {}) {
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    let frame = 0;

    frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const target = isTouch() ? panel : pickInitialFocus(panel, { preferField });
      try {
        target?.focus?.({ preventScroll: true });
      } catch {
        /* ignore */
      }
    });

    function onKeyDown(event) {
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const active = document.activeElement;
      // Another layer on top (a confirmation over a drawer) handles its own Tab
      if (active && active !== document.body && !panel.contains(active)) return;
      const nodes = [...panel.querySelectorAll(FOCUSABLE)].filter(visible);
      if (!nodes.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && (active === first || active === panel || active === document.body)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === document.body)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (previous && previous.isConnected && typeof previous.focus === 'function') {
        try {
          previous.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
    };
  }, [open, panelRef, preferField]);
}
