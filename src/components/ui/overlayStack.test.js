import { afterEach, describe, expect, it } from 'vitest';
import {
  __resetOverlayStackForTests,
  getOverlayStackSnapshot,
  getTopOverlay,
  hasOpenDrawer,
  isTopOverlay,
  popOverlay,
  pushOverlay,
} from './overlayStack.js';

describe('overlayStack', () => {
  afterEach(() => {
    __resetOverlayStackForTests();
  });

  it('stacks drawer under modal and reports topmost for Escape', () => {
    const drawerId = pushOverlay({ kind: 'drawer', onEscape: () => {} });
    expect(hasOpenDrawer()).toBe(true);
    expect(isTopOverlay(drawerId)).toBe(true);

    const modalId = pushOverlay({ kind: 'modal', onEscape: () => {} });
    expect(isTopOverlay(drawerId)).toBe(false);
    expect(isTopOverlay(modalId)).toBe(true);
    expect(getTopOverlay()?.kind).toBe('modal');
    expect(getOverlayStackSnapshot()).toEqual([
      { id: drawerId, kind: 'drawer' },
      { id: modalId, kind: 'modal' },
    ]);

    popOverlay(modalId);
    expect(isTopOverlay(drawerId)).toBe(true);
    expect(hasOpenDrawer()).toBe(true);
  });

  it('ref-counts body scroll lock across nested overlays', () => {
    document.body.style.overflow = '';
    const a = pushOverlay({ kind: 'drawer' });
    expect(document.body.style.overflow).toBe('hidden');
    const b = pushOverlay({ kind: 'modal' });
    expect(document.body.style.overflow).toBe('hidden');
    popOverlay(b);
    expect(document.body.style.overflow).toBe('hidden');
    popOverlay(a);
    expect(document.body.style.overflow).toBe('');
  });
});
