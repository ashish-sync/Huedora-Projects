import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HcwBackoutNotice } from './HcwBackoutNotice.jsx';
import { campApi } from '../campOpsApi.js';

const camp = { hcwBackout: { at: '2027-01-12T04:30:00.000Z', words: 'I can’t come' } };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('HcwBackoutNotice', () => {
  it('shows the HCW’s words and confirms that they are still coming', async () => {
    const saved = { hcwBackoutOpen: false };
    const call = vi.spyOn(campApi, 'hcwStillComing').mockResolvedValue({ data: saved });
    const onSettled = vi.fn();
    render(<HcwBackoutNotice camp={camp} campId="c1" onSettled={onSettled} />);
    expect(screen.getByText(/I can’t come/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Still coming' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(saved));
    expect(call).toHaveBeenCalledWith('c1');
  });

  it('says so when it could not be saved', async () => {
    vi.spyOn(campApi, 'hcwStillComing').mockRejectedValue(new Error('This is already settled.'));
    const onSettled = vi.fn();
    render(<HcwBackoutNotice camp={camp} campId="c1" onSettled={onSettled} />);
    fireEvent.click(screen.getByRole('button', { name: 'Still coming' }));
    expect(await screen.findByText('This is already settled.')).toBeTruthy();
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('has no button for someone who cannot edit the camp', () => {
    render(<HcwBackoutNotice camp={{ hcwBackout: { words: '' } }} campId="c1" disabled onSettled={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
