import { useCallback, useEffect, useRef, useState } from 'react';
import { useZen } from '../ZenContext.jsx';
import ZenIcon from './ZenIcon.jsx';
import '../zenLauncher.css';

export const ZEN_FAB_POSITION_KEY = 'tylo.zen.fabPosition';
/** Movement before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD_PX = 6;
/** One Shift + Up/Down step. */
const KEY_STEP_PX = 48;
/** Space kept clear under the app header so the button never hides behind it. */
const TOP_RESERVE_PX = 72;

const DEFAULT_POSITION = { side: 'right', offset: 0 };

export function readFabPosition() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(ZEN_FAB_POSITION_KEY) || 'null');
    if (saved && (saved.side === 'left' || saved.side === 'right') && Number.isFinite(saved.offset)) {
      return { side: saved.side, offset: Math.max(0, saved.offset) };
    }
  } catch {
    /* private mode or bad JSON: use the default corner */
  }
  return DEFAULT_POSITION;
}

function saveFabPosition(position) {
  try {
    window.localStorage.setItem(ZEN_FAB_POSITION_KEY, JSON.stringify(position));
  } catch {
    /* not saved; the position still applies for this visit */
  }
}

/** Highest offset (px above the default bottom spot) that keeps the button on screen. */
function maxOffset(size, inset) {
  return Math.max(0, window.innerHeight - TOP_RESERVE_PX - size - 2 * inset);
}

/**
 * Floating Zen button. Starts bottom-right; people can drag it to either side and any height
 * (or use Shift + arrow keys) so it never blocks a button underneath. The spot is remembered.
 * Hidden (but still focusable) while the drawer is open; see zenLauncher.css.
 */
export default function ZenLauncherButton() {
  const { isOpen, toggleDrawer, drawerId, launcherRef } = useZen();
  const [position, setPosition] = useState(readFabPosition);
  const [, setViewportTick] = useState(0);
  const drag = useRef(null);
  const suppressClick = useRef(false);

  // Re-clamp when the window size changes so the button can't end up off screen
  useEffect(() => {
    const onResize = () => setViewportTick((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const metrics = () => {
    const el = launcherRef?.current;
    const rect = el?.getBoundingClientRect?.();
    const size = rect?.width || 52;
    const inset = el ? parseFloat(window.getComputedStyle(el).getPropertyValue('--zen-fab-inset')) * 16 || 20 : 20;
    return { size, inset };
  };

  const commit = useCallback((next) => {
    setPosition(next);
    saveFabPosition(next);
  }, []);

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    drag.current = { startX: event.clientX, startY: event.clientY, dx: 0, dy: 0, moved: false, id: event.pointerId };
    // Capture now so a quick flick that leaves the button still drags it (a plain click is unaffected)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* pointer already released */
    }
  };

  const onPointerMove = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    d.dx = event.clientX - d.startX;
    d.dy = event.clientY - d.startY;
    if (!d.moved && Math.hypot(d.dx, d.dy) < DRAG_THRESHOLD_PX) return;
    if (!d.moved) {
      d.moved = true;
      event.currentTarget.classList.add('is-dragging');
    }
    event.currentTarget.style.translate = `${d.dx}px ${d.dy}px`;
  };

  const endDrag = (event) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const el = event.currentTarget;
    try {
      el.releasePointerCapture?.(d.id);
    } catch {
      /* already released */
    }
    if (!d.moved) return;
    el.classList.remove('is-dragging');
    el.style.translate = '';
    suppressClick.current = true;
    const { size, inset } = metrics();
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + d.dx + size / 2;
    const bottomGap = window.innerHeight - (rect.bottom + d.dy);
    const offset = Math.round(Math.min(maxOffset(size, inset), Math.max(0, bottomGap - inset)));
    commit({ side: centerX < window.innerWidth / 2 ? 'left' : 'right', offset });
  };

  const onClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    toggleDrawer();
  };

  const onKeyDown = (event) => {
    if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    const { size, inset } = metrics();
    let next = null;
    if (event.key === 'ArrowLeft') next = { ...position, side: 'left' };
    else if (event.key === 'ArrowRight') next = { ...position, side: 'right' };
    else if (event.key === 'ArrowUp') next = { ...position, offset: Math.min(maxOffset(size, inset), position.offset + KEY_STEP_PX) };
    else if (event.key === 'ArrowDown') next = { ...position, offset: Math.max(0, position.offset - KEY_STEP_PX) };
    if (!next) return;
    event.preventDefault();
    commit(next);
  };

  const { size, inset } = metrics();
  const offset = Math.min(position.offset, maxOffset(size, inset));

  return (
    <button
      ref={launcherRef}
      type="button"
      className={`zen-fab zen-fab--${position.side}${isOpen ? ' is-active' : ''}`}
      style={{ '--zen-fab-offset': `${offset}px` }}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
      title="Ask Zen (Alt + Z). Drag, or Shift + arrow keys, to move me"
      aria-label="Ask Zen"
      aria-description="Drag, or press Shift and an arrow key, to move this button"
      aria-keyshortcuts="Alt+Z"
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-controls={isOpen ? drawerId : undefined}
    >
      <ZenIcon size={30} />
    </button>
  );
}
