import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable, { CellText } from './DataTable.jsx';

const Icon = () => <svg />;
const columns = [
  { key: 'name', label: 'Name', render: (r) => <CellText strong sub={r.city}>{r.name}</CellText> },
  { key: 'qty', label: 'Qty', align: 'right', render: (r) => r.qty },
];
const rows = [
  { _id: '1', name: 'Alpha', city: 'Pune', qty: 3 },
  { _id: '2', name: 'Beta', qty: 5 },
];
const show = (props) =>
  render(<DataTable label="Things" columns={columns} rows={rows} rowName={(r) => r.name} empty={{ title: 'Nothing yet' }} {...props} />);

describe('DataTable', () => {
  afterEach(cleanup);

  it('shows up to two actions as icons, and does not open the row when one is used', async () => {
    const onEdit = vi.fn();
    const onRowClick = vi.fn();
    show({ onRowClick, actions: (r) => [{ label: 'Edit', icon: Icon, onClick: () => onEdit(r) }, false] });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit: Beta' }));
    expect(onEdit).toHaveBeenCalledWith(rows[1]);
    expect(onRowClick).not.toHaveBeenCalled();
    await user.click(screen.getByText('Alpha'));
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });

  it('puts three or more actions in a menu, on every row of the table', async () => {
    const onRowClick = vi.fn();
    const onDelete = vi.fn();
    const all = ['Edit', 'Copy', 'Delete'].map((label) => ({ label, icon: Icon, onClick: label === 'Delete' ? onDelete : vi.fn() }));
    show({ onRowClick, actions: (r) => (r._id === '1' ? all : all.slice(0, 1)) });
    const user = userEvent.setup();
    expect(screen.getAllByRole('button', { name: /^Actions: / })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Actions: Alpha' }));
    expect(document.activeElement.textContent).toBe('Edit');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Actions: Beta' }));
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem')).toHaveLength(1);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Actions: Beta' }));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('ticks rows without opening them, and marks ticked and current rows', async () => {
    const onRowClick = vi.fn();
    const selection = { selected: new Set(['2']), onToggle: vi.fn(), onToggleAll: vi.fn() };
    show({ onRowClick, selection, isCurrent: (r) => r._id === '1' });
    const user = userEvent.setup();
    const beta = screen.getByRole('checkbox', { name: 'Select Beta' });
    expect(beta.checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Select all' }).checked).toBe(false);
    expect(document.querySelectorAll('tr.is-current')).toHaveLength(2);
    await user.click(beta);
    expect(selection.onToggle).toHaveBeenCalledWith('2');
    await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(selection.onToggleAll).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('shows the empty message only once loading is done', () => {
    const { rerender } = show({ rows: [], loading: true });
    expect(screen.queryByText('Nothing yet')).toBeNull();
    rerender(<DataTable label="Things" columns={columns} rows={[]} empty={{ title: 'Nothing yet' }} />);
    expect(screen.getByText('Nothing yet')).toBeTruthy();
    expect(screen.queryByText('Actions')).toBeNull();
  });

  it('says there is nothing to show when a screen gives no empty message', () => {
    render(<DataTable label="Things" columns={columns} rows={[]} />);
    expect(screen.getByText('No records to show')).toBeTruthy();
  });

  it('shows rows under headings that open and close, with one tick box for the whole group', async () => {
    const selection = {
      selected: new Set(),
      onToggle: vi.fn(),
      onToggleMany: vi.fn(),
      blocked: (r) => r._id === '2' && 'Paid one at a time',
    };
    const group = { key: 'g', label: 'Pune', meta: '2 items', rows, open: true, onToggle: vi.fn() };
    const { rerender } = show({ rows: [], selection, groups: [group] });
    const user = userEvent.setup();
    expect(screen.getByRole('checkbox', { name: 'Select Beta' }).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Select group Pune' }));
    expect(selection.onToggleMany).toHaveBeenCalledWith(['1'], true);
    await user.click(screen.getByRole('button', { name: 'Collapse group Pune' }));
    expect(group.onToggle).toHaveBeenCalledTimes(1);
    rerender(<DataTable label="Things" columns={columns} rows={[]} groups={[{ ...group, open: false }]} empty={{ title: 'Nothing yet' }} />);
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.queryByText('Nothing yet')).toBeNull();
  });

  it('opens a row once, from its button or from the row itself', async () => {
    const onToggle = vi.fn();
    const expand = { open: new Set(['2']), onToggle, label: (r, open) => `${open ? 'Hide' : 'Show'} ${r.name}`, render: (r) => `More about ${r.name}` };
    show({ expand });
    const user = userEvent.setup();
    expect(screen.getByText('More about Beta')).toBeTruthy();
    expect(screen.queryByText('More about Alpha')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show Alpha' }));
    expect(onToggle.mock.calls).toEqual([['1']]);
    await user.click(screen.getByText('Beta'));
    expect(onToggle.mock.calls).toEqual([['1'], ['2']]);
  });
});
