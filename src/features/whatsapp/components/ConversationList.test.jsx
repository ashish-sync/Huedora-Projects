import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConversationList from './ConversationList.jsx';

afterEach(cleanup);
const waitingByGroup = { hcw: 9, client: 6, internal: 2, unknown: 1 };
const show = (props) => render(<ConversationList onSelect={() => {}} onQueryChange={() => {}} onFilterChange={() => {}} waitingCount={18} waitingByGroup={waitingByGroup} {...props} />);

describe('ConversationList groups', () => {
  it('shows who needs a reply in each group and opens one', async () => {
    const onGroupChange = vi.fn();
    show({ onGroupChange });
    expect(screen.getByRole('option', { name: 'Needs reply (18)' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'HCW, 9 need a reply' }));
    expect(onGroupChange).toHaveBeenCalledWith('hcw');
  });

  it('counts "Needs reply" for the open group and says when it is empty', () => {
    show({ group: 'internal' });
    expect(screen.getByRole('option', { name: 'Needs reply (2)' })).toBeTruthy();
    expect(screen.getByText('No internal conversations')).toBeTruthy();
  });

  it('tells someone who sees only their team’s programs why the list is empty', () => {
    show({ limited: true, waitingCount: 0, waitingByGroup: {} });
    expect(screen.getByText('No conversations in your programs')).toBeTruthy();
    cleanup();
    show({ limited: true, group: 'hcw' });
    expect(screen.queryByText('No conversations in your programs')).toBeNull();
  });

  it('labels a person by group when no role is saved', () => {
    show({ conversations: [
      { id: '1', contact: { displayName: 'Asha' }, group: 'internal' },
      { id: '2', contact: { displayName: 'Ravi' }, group: 'client', knownAs: { name: 'Ravi', role: 'Client, Demo Pharma' } },
    ] });
    expect(screen.getByText('Tylo team')).toBeTruthy();
    expect(screen.getByText('Client, Demo Pharma')).toBeTruthy();
  });

  it('offers to search everyone when a filter hides the person searched for', async () => {
    const onGroupChange = vi.fn();
    const onFilterChange = vi.fn();
    show({ query: 'ravi', group: 'client', onGroupChange, onFilterChange });
    await userEvent.click(screen.getByRole('button', { name: 'Search everyone' }));
    expect(onGroupChange).toHaveBeenCalledWith('');
    expect(onFilterChange).toHaveBeenCalledWith('all');
    cleanup();
    show({ query: 'ravi' });
    expect(screen.queryByRole('button', { name: 'Search everyone' })).toBeNull();
  });
});
