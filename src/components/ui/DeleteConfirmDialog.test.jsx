import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DeleteConfirmDialog, { deletionReasonBody } from './DeleteConfirmDialog.jsx';

describe('DeleteConfirmDialog', () => {
  it('keeps Delete disabled until remark is long enough', async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(
      <DeleteConfirmDialog
        open
        title="Delete contact"
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    );

    const confirm = screen.getByRole('button', { name: 'Delete' });
    expect(confirm.disabled).toBe(true);

    await user.type(screen.getByLabelText(/Deletion remark/i), 'no');
    expect(confirm.disabled).toBe(true);

    await user.clear(screen.getByLabelText(/Deletion remark/i));
    await user.type(screen.getByLabelText(/Deletion remark/i), 'Duplicate record');
    expect(confirm.disabled).toBe(false);

    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith('Duplicate record');
  });

  it('builds standardized deletionReason body', () => {
    expect(deletionReasonBody('  Because  ')).toEqual({ deletionReason: 'Because' });
  });
});
