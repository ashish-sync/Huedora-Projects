import { useLayoutEffect } from 'react';

const CARD_SELECTOR = '.tylo-home-schedule-panel';
const MIN_WIDTH = 1024; // below this the header search is hidden
const STYLE_KEYS = ['width', 'max-width', 'margin-left', 'margin-right'];

function resetStyles(el) {
  STYLE_KEYS.forEach((key) => el.style.removeProperty(key));
}

/**
 * On Home, give the header search the same left and right edges as the Camp Schedule card.
 * It re-measures when the window, sidebar or card size changes. Other pages keep the
 * default centred search.
 */
export default function useHomeSearchAlign(searchRef, enabled) {
  useLayoutEffect(() => {
    const form = searchRef.current;
    if (!form) return undefined;
    if (!enabled || typeof window === 'undefined') {
      resetStyles(form);
      return undefined;
    }

    let frame = 0;
    let cardObserved = null;
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => schedule()) : null;

    function align() {
      const card = document.querySelector(CARD_SELECTOR);
      if (!card || window.innerWidth < MIN_WIDTH) {
        resetStyles(form);
        return;
      }
      if (resize && cardObserved !== card) {
        if (cardObserved) resize.unobserve(cardObserved);
        resize.observe(card);
        cardObserved = card;
      }
      // Measure the search's whole grid cell: let it fill the cell for a moment.
      form.style.setProperty('max-width', 'none');
      form.style.setProperty('width', '100%');
      form.style.setProperty('margin-left', '0px');
      form.style.setProperty('margin-right', '0px');
      const cell = form.getBoundingClientRect();
      const cellLeft = cell.left;
      const cellRight = cell.right;
      const target = card.getBoundingClientRect();
      const left = Math.max(target.left, cellLeft);
      const right = Math.min(target.right, cellRight);
      if (right - left < 240) {
        resetStyles(form);
        return;
      }
      form.style.setProperty('max-width', 'none');
      form.style.setProperty('width', `${right - left}px`);
      form.style.setProperty('margin-left', `${left - cellLeft}px`);
      form.style.setProperty('margin-right', '0px');
    }

    function schedule() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(align);
    }

    // The card mounts after the page's data loads: watch for it until it is there.
    const main = document.getElementById('main-content');
    const mutations =
      main && typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (!cardObserved || !document.contains(cardObserved)) schedule();
          })
        : null;
    mutations?.observe(main, { childList: true, subtree: true });
    if (main) resize?.observe(main);
    window.addEventListener('resize', schedule);
    schedule();

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      mutations?.disconnect();
      resize?.disconnect();
      resetStyles(form);
    };
  }, [searchRef, enabled]);
}
