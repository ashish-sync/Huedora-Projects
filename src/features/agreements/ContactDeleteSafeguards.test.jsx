import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ContactDeleteFlow from './ContactDeleteFlow.jsx';
import DeletedContactsDialog from './DeletedContactsDialog.jsx';

const api = vi.fn();
vi.mock('../../shared/api.js', () => ({ api: (...args) => api(...args) }));

const CONTACT = { _id: 'c1', name: 'Asha Worker' };

describe('ContactDeleteFlow', () => {
  beforeEach(() => api.mockReset());
  afterEach(cleanup);

  it('explains blockers and offers no delete', async () => {
    api.mockResolvedValueOnce({
      data: {
        blockers: [{ code: 'UNPAID_PAYOUTS', label: 'Camp payouts not yet paid', count: 1, items: [{ id: 'k1', label: 'C-101 · 2026-12-01' }] }],
        warnings: [],
      },
    });
    const onCancel = vi.fn();
    render(<ContactDeleteFlow contact={CONTACT} onCancel={onCancel} onDeleted={vi.fn()} />);
    expect(await screen.findByText("This contact can't be deleted yet")).toBeTruthy();
    expect(screen.getByText('C-101 · 2026-12-01')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Delete contact/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    expect(onCancel).toHaveBeenCalled();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('requires acknowledging warnings before deleting', async () => {
    const user = userEvent.setup();
    api
      .mockResolvedValueOnce({
        data: {
          blockers: [],
          warnings: [{ code: 'UPCOMING_CAMPS', label: 'Upcoming camps still assigned', count: 1, items: [{ id: 'k2', label: 'C-202 · 2099-01-15' }] }],
        },
      })
      .mockResolvedValueOnce({ data: { ok: true } });
    const onDeleted = vi.fn();
    render(<ContactDeleteFlow contact={CONTACT} onCancel={vi.fn()} onDeleted={onDeleted} />);

    expect(await screen.findByText('C-202 · 2099-01-15')).toBeTruthy();
    // The dialog focuses its first field a frame after opening; typing before that loses characters.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('checkbox')));
    await user.type(screen.getByLabelText(/Deletion remark/), 'Left the programme');
    const del = screen.getByRole('button', { name: 'Delete contact' });
    expect(del.disabled).toBe(true);

    await user.click(screen.getByRole('checkbox'));
    expect(del.disabled).toBe(false);
    await user.click(del);

    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(api).toHaveBeenLastCalledWith('/contacts/c1/delete', {
      method: 'POST',
      body: { deletionReason: 'Left the programme', confirmWarnings: true },
    });
  });
});

describe('DeletedContactsDialog', () => {
  beforeEach(() => api.mockReset());
  afterEach(cleanup);

  it('lists deleted contacts and restores one', async () => {
    const user = userEvent.setup();
    const row = {
      _id: 'd1',
      name: 'Ravi Old',
      contactCategory: 'Healthcare Worker',
      contact: '9876500011',
      deletedAt: '2026-12-10T05:30:00.000Z',
      deletedByEmail: 'admin@tylo.test',
      deletionReason: 'Duplicate entry',
      documentCount: 4,
    };
    api
      .mockResolvedValueOnce({ data: [row], meta: { total: 1 } })
      .mockResolvedValueOnce({ data: { ok: true } })
      .mockResolvedValueOnce({ data: [], meta: { total: 0 } });
    const onRestored = vi.fn();
    render(<DeletedContactsDialog open onClose={vi.fn()} onRestored={onRestored} />);

    expect(await screen.findByText('Ravi Old')).toBeTruthy();
    expect(screen.getByText('Duplicate entry')).toBeTruthy();
    expect(screen.getByText('admin@tylo.test')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Restore' }));
    const dialogs = screen.getAllByRole('button', { name: 'Restore' });
    await user.click(dialogs[dialogs.length - 1]);

    await waitFor(() => expect(onRestored).toHaveBeenCalled());
    expect(api).toHaveBeenCalledWith('/contacts/d1/restore', { method: 'POST', body: {} });
    expect(await screen.findByText(/restored to the Contact Directory/)).toBeTruthy();
  });
});
