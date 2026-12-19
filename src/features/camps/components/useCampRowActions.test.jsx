import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import RowActions from '../../../components/ui/RowActions.jsx';
import { useCampRowActions } from './useCampRowActions.jsx';

vi.mock('../utils/campAssignmentCopy', () => ({
  copyCampAssignmentDetailsFromRecord: vi.fn().mockResolvedValue({ copied: true, activityFormUrl: 'http://x/e/1' }),
}));

const CAMP = {
  _id: '1', campId: 'C-1', status: 'approved', assignmentStatus: 'Assigned', lifecycleStage: 'execution',
  executionStatus: 'Ongoing', campDate: '2000-01-01', startTime: '09:00',
};

function Row({ camp, ...rights }) {
  const { actionsFor, dialogs } = useCampRowActions({
    canEdit: () => true, canApprove: true, canDelete: true, hasPermission: () => true, onApprove: vi.fn(), onAction: vi.fn(), ...rights,
  });
  return (
    <>
      <RowActions items={actionsFor(camp).filter(Boolean)} subject={camp.campId} />
      {dialogs}
    </>
  );
}
const show = (stage, camp, rights) =>
  render(<MemoryRouter><Row stage={stage} camp={{ ...CAMP, ...camp }} {...rights} /></MemoryRouter>);
/** Icons in the row, then what is in the "…" menu. */
async function actions() {
  const icons = [...document.querySelectorAll('.row-action')].map((b) => b.getAttribute('aria-label').replace(': C-1', ''));
  if (!icons.includes('Actions')) return [icons, []];
  await userEvent.click(screen.getByRole('button', { name: 'Actions: C-1' }));
  return [icons.filter((i) => i !== 'Actions'), screen.getAllByRole('menuitem').map((b) => b.textContent)];
}

describe('useCampRowActions', () => {
  afterEach(cleanup);

  it.each([
    ['request', { status: 'pending_review' }, ['Approve camp'], ['Camp details', 'Edit camp', 'Delete camp']],
    ['request', { status: 'approved' }, [], ['Camp details', 'Edit camp', 'Delete camp']],
    ['assignment', { assignmentStatus: 'Pending', lifecycleStage: 'assignment' }, ['Assign healthcare worker'], ['Raise hiring request in Request One', 'Delete camp']],
    ['assignment', {}, ['Copy details'], ['Change healthcare worker', 'Raise hiring request in Request One', 'Delete camp']],
    ['execution', {}, ['Copy details'], ['Edit camp', 'Delete camp']],
    ['execution', { assignmentStatus: 'Pending' }, ['Edit camp', 'Delete camp'], []],
    ['financial', {}, ['View payment status and UTR'], ['Edit payouts / financial', 'Delete camp']],
  ])('%s %o', async (stage, camp, icons, menu) => {
    show(stage, camp);
    expect(await actions()).toEqual([icons, menu]);
  });

  it('offers only what the person may do', async () => {
    show('request', { status: 'pending_review' }, { canEdit: () => false, canApprove: false, canDelete: false });
    expect(await actions()).toEqual([['Camp details'], []]);
  });

  it('shows Edit Other Payouts for a cancelled camp that can no longer be edited', async () => {
    show('execution', { status: 'cancelled', executionStatus: 'Cancelled by Tylo' }, { canEdit: () => false, canDelete: false });
    expect(await actions()).toEqual([['Edit Other Payouts'], []]);
  });

  it('says why a camp cannot be approved, and opens its details', async () => {
    show('request', { status: 'pending_review', canApprove: false, approvalBlockers: ['No PIN code'] });
    const approve = screen.getByRole('button', { name: 'Approve camp: C-1' });
    expect([approve.disabled, approve.title]).toEqual([true, 'No PIN code']);
    await userEvent.click(screen.getByRole('button', { name: 'Actions: C-1' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Camp details' }));
    expect(screen.getByRole('dialog').textContent).toContain('No PIN code');
  });

  it('confirms that the details were copied', async () => {
    show('execution');
    await userEvent.click(screen.getByRole('button', { name: 'Copy details: C-1' }));
    expect(await screen.findByRole('button', { name: 'Copied with Activity Form: C-1' })).toBeTruthy();
  });
});
