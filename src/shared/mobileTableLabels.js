/**
 * Mobile table labels — presentation only.
 *
 * On phones, list tables are shown as stacked cards (see
 * styles/patches/responsive.css, "Data tables as cards"). Cards need each
 * cell's column name, so this copies the header text of every column onto
 * its body cells as `data-label`, and marks the table with
 * `data-mobile-cards`. It never touches data, events or React state.
 *
 * Tables opt out with `data-no-mobile-cards` on the table or an ancestor,
 * and document previews / bespoke layouts are excluded below.
 */

const EXCLUDE_SELECTOR = [
  '[data-no-mobile-cards]',
  '.camps-table', // Camp One has its own card layout
  '.tylo-home', // home dashboard mini tables
  '.ib-canvas', // invoice / document builders (A4 preview)
  '.entity-table-mock-card', // finance document style preview
  '.finance-payout-pivot-table-wrap', // pivot grid reads better scrolled
  '.docx-wrapper',
].join(', ');

const MIN_COLUMNS = 3;

function headerLabels(table) {
  const head = table.tHead;
  if (!head || !head.rows.length) return null;
  const row = head.rows[head.rows.length - 1];
  const labels = [];
  for (const th of row.cells) {
    const text = (th.textContent || '').replace(/\s+/g, ' ').trim();
    const span = th.colSpan || 1;
    for (let i = 0; i < span; i += 1) labels.push(text);
  }
  return labels.length >= MIN_COLUMNS ? labels : null;
}

export function labelTable(table) {
  if (!table || table.closest(EXCLUDE_SELECTOR)) return false;
  const labels = headerLabels(table);
  if (!labels || !table.tBodies.length) return false;

  if (!table.hasAttribute('data-mobile-cards')) table.setAttribute('data-mobile-cards', '');
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      let col = 0;
      for (const cell of row.cells) {
        const label = labels[col] ?? '';
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
        col += cell.colSpan || 1;
      }
    }
  }
  return true;
}

export function labelTablesIn(root) {
  root.querySelectorAll('main table').forEach(labelTable);
}

/**
 * Keep labels current as React renders. Watches node/text changes only (not
 * attributes), so writing data-label never re-triggers it.
 */
export function installMobileTableLabels(root = document.body) {
  if (typeof MutationObserver === 'undefined' || !root) return () => {};
  let queued = false;
  const run = () => {
    queued = false;
    labelTablesIn(root);
  };
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  run();
  return () => observer.disconnect();
}
