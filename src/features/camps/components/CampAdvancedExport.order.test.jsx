import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { defaultOrder, isDefaultOrder, keepKnownKeys, mergeSelection, moveItem } from '../utils/exportColumnOrder.js';

const SECTIONS = [
  {
    id: 'request',
    label: 'Request',
    columns: [
      { key: 'campId', label: 'Camp ID' },
      { key: 'clientName', label: 'Client' },
    ],
  },
  {
    id: 'execution',
    label: 'Execution',
    columns: [
      { key: 'campDate', label: 'Camp Date' },
      { key: 'hcwName', label: 'HCW' },
    ],
  },
];
const ALL = ['campId', 'clientName', 'campDate', 'hcwName'];

const api = vi.hoisted(() => ({
  fields: vi.fn(),
  templates: vi.fn(),
  saveTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  download: vi.fn(),
}));
vi.mock('../campOpsApi.js', () => ({ exportApi: api }));

const { CampAdvancedExport } = await import('./CampAdvancedExport.jsx');

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('export column order helpers', () => {
  it('keeps positions when ticking, appends new columns, and moves items', () => {
    expect(mergeSelection(['hcwName', 'campId'], ['hcwName', 'campId', 'clientName'], ALL)).toEqual(['hcwName', 'campId', 'clientName']);
    expect(mergeSelection(['hcwName', 'campId', 'clientName'], ['hcwName', 'clientName'], ALL)).toEqual(['hcwName', 'clientName']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 9)).toEqual(['b', 'c', 'a']);
    expect(keepKnownKeys(['hcwName', 'gone', 'campId', 'hcwName'], ALL)).toEqual(['hcwName', 'campId']);
    expect(defaultOrder(['hcwName', 'campId'], ALL)).toEqual(['campId', 'hcwName']);
    expect(isDefaultOrder(['campId', 'hcwName'], ALL)).toBe(true);
    expect(isDefaultOrder(['hcwName', 'campId'], ALL)).toBe(false);
  });
});

describe('Advanced export column order', () => {
  async function renderBuilder(templates = []) {
    api.fields.mockResolvedValue({ data: { data: { sections: SECTIONS } } });
    api.templates.mockResolvedValue({ data: { data: templates } });
    api.download.mockResolvedValue(undefined);
    api.saveTemplate.mockImplementation(async (payload) => ({ data: { data: { _id: 't-new', ...payload } } }));
    render(<CampAdvancedExport dateFrom="2026-12-01" dateTo="2026-12-31" format="xlsx" />);
    await screen.findByRole('complementary', { name: 'Column order' });
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
  }

  const orderLabels = () =>
    within(screen.getByRole('complementary', { name: 'Column order' }))
      .getAllByRole('listitem')
      .map((li) => li.getAttribute('aria-label'));

  it('lists ticked columns in the order chosen, reorders with arrows, and exports that sequence', async () => {
    await renderBuilder();
    fireEvent.click(screen.getByRole('tab', { name: /Execution/ }));
    fireEvent.click(screen.getByLabelText('HCW'));
    fireEvent.click(screen.getByRole('tab', { name: /Request/ }));
    fireEvent.click(screen.getByLabelText('Camp ID'));
    expect(orderLabels()).toEqual(['1. HCW', '2. Camp ID']);

    fireEvent.click(screen.getByRole('button', { name: 'Move Camp ID up' }));
    expect(orderLabels()).toEqual(['1. Camp ID', '2. HCW']);
    expect(screen.getByRole('button', { name: 'Reset order' }).disabled).toBe(true);

    fireEvent.keyDown(screen.getAllByRole('listitem')[0], { key: 'ArrowDown', altKey: true });
    expect(orderLabels()).toEqual(['1. HCW', '2. Camp ID']);
    expect(screen.getByRole('button', { name: 'Reset order' }).disabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    expect(api.download).toHaveBeenCalledWith(expect.objectContaining({ columns: ['hcwName', 'campId'] }));

    fireEvent.click(screen.getByRole('button', { name: 'Reset order' }));
    expect(orderLabels()).toEqual(['1. Camp ID', '2. HCW']);

    fireEvent.click(screen.getByRole('button', { name: 'Remove HCW' }));
    expect(orderLabels()).toEqual(['1. Camp ID']);
    expect(screen.getByLabelText('Camp ID').checked).toBe(true);
  });

  it('saves the custom order in a template and restores it when loaded', async () => {
    await renderBuilder([{ _id: 't1', name: 'HCW first', columns: ['hcwName', 'clientName', 'campId'] }]);
    fireEvent.change(screen.getByLabelText('Load saved export template'), { target: { value: 't1' } });
    expect(orderLabels()).toEqual(['1. HCW', '2. Client', '3. Camp ID']);

    fireEvent.click(screen.getByRole('button', { name: 'Move Camp ID up' }));
    fireEvent.change(screen.getByPlaceholderText('Template name'), { target: { value: 'Mine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.saveTemplate).toHaveBeenCalledWith(expect.objectContaining({ columns: ['hcwName', 'campId', 'clientName'] }));
  });

  it('supports drag and drop by the handle', async () => {
    await renderBuilder([{ _id: 't1', name: 'Three', columns: ['campId', 'clientName', 'hcwName'] }]);
    fireEvent.change(screen.getByLabelText('Load saved export template'), { target: { value: 't1' } });
    const rows = screen.getAllByRole('listitem');
    // Rows are 30px tall, stacked from y=0
    rows.forEach((row, i) => {
      row.getBoundingClientRect = () => ({ top: i * 30, height: 30, bottom: i * 30 + 30, left: 0, right: 200, width: 200 });
    });
    const handle = rows[2].querySelector('.camp-export-order-handle');
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: 75 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 5 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 5 });
    expect(orderLabels()).toEqual(['1. HCW', '2. Camp ID', '3. Client']);
  });

  it('asks for a remark before deleting a template and sends it', async () => {
    await renderBuilder([{ _id: 't1', name: 'Weekly', columns: ['campId'] }]);
    api.deleteTemplate.mockResolvedValue({ data: { data: { ok: true } } });
    fireEvent.change(screen.getByLabelText('Load saved export template'), { target: { value: 't1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Delete/ }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: 'Delete' });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(dialog.getByLabelText(/Deletion remark/), { target: { value: 'No longer used' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.deleteTemplate).toHaveBeenCalledWith('t1', { deletionReason: 'No longer used' });
    expect(screen.queryByText('Weekly')).toBeNull();
  });
});
