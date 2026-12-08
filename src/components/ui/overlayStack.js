/**
 * Global overlay registry for FormShell drawers + ModalShell confirms.
 * Ensures Escape closes the topmost layer and body scroll lock is ref-counted.
 */

let seq = 0;
/** @type {{ id: string, kind: 'drawer' | 'modal', onEscape: (() => void) | null }[]} */
let stack = [];
let scrollLocks = 0;
let previousOverflow = '';

export function pushOverlay({ kind = 'modal', onEscape = null } = {}) {
  const id = `overlay-${++seq}`;
  stack.push({ id, kind, onEscape });
  if (scrollLocks === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
  return id;
}

export function popOverlay(id) {
  const before = stack.length;
  stack = stack.filter((entry) => entry.id !== id);
  if (stack.length === before) return;
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) {
    document.body.style.overflow = previousOverflow || '';
    previousOverflow = '';
  }
}

export function isTopOverlay(id) {
  if (!stack.length) return false;
  return stack[stack.length - 1]?.id === id;
}

export function getTopOverlay() {
  return stack.length ? stack[stack.length - 1] : null;
}

export function hasOpenDrawer() {
  return stack.some((entry) => entry.kind === 'drawer');
}

export function getOverlayStackSnapshot() {
  return stack.map((entry) => ({ id: entry.id, kind: entry.kind }));
}

/** @internal test helper */
export function __resetOverlayStackForTests() {
  stack = [];
  scrollLocks = 0;
  previousOverflow = '';
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
}
