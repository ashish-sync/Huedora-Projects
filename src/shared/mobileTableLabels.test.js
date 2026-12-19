// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { labelTable, labelTablesIn } from './mobileTableLabels.js';

function mount(html) {
  document.body.innerHTML = html;
  return document.body;
}

describe('mobileTableLabels', () => {
  it('copies header text onto body cells, honouring colspan', () => {
    const root = mount(`<main><table>
      <thead><tr><th></th><th>Name</th><th colspan="2">Dates</th><th>Status</th></tr></thead>
      <tbody><tr><td><input type="checkbox"></td><td>A</td><td>1</td><td>2</td><td>Ok</td></tr></tbody>
    </table></main>`);
    labelTablesIn(root);
    const table = root.querySelector('table');
    expect(table.hasAttribute('data-mobile-cards')).toBe(true);
    const labels = [...table.querySelectorAll('tbody td')].map((td) => td.dataset.label);
    expect(labels).toEqual(['', 'Name', 'Dates', 'Dates', 'Status']);
  });

  it('skips excluded tables and tables with too few columns', () => {
    const root = mount(`<main>
      <table class="docx-wrapper"><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table>
      <table id="small"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>
      <div data-no-mobile-cards><table id="opt"><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table></div>
    </main>`);
    labelTablesIn(root);
    expect(root.querySelector('[data-mobile-cards]')).toBeNull();
    expect(root.querySelector('[data-label]')).toBeNull();
  });

  it('labels an empty-state row spanning every column', () => {
    const root = mount(`<main><table>
      <thead><tr><th>A</th><th>B</th><th>C</th></tr></thead>
      <tbody><tr><td colspan="3">No rows</td></tr></tbody>
    </table></main>`);
    expect(labelTable(root.querySelector('table'))).toBe(true);
    expect(root.querySelector('td').dataset.label).toBe('A');
  });
});
