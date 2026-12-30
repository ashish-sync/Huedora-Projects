import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FixOldRecordsDialog } from './FixOldRecordsDialog.jsx';
import { clientApi } from '../campOpsApi.js';

vi.mock('../campOpsApi.js', () => ({
  clientApi: {
    fixOldRecordsPreview: vi.fn(),
    fixOldRecords: vi.fn(),
  },
}));

const client = { _id: 'c1', name: 'Parle Co' };

const preview = {
  clientId: 'c1',
  name: 'Parle Co',
  dryRun: true,
  nameFixes: { total: 100, areas: [{ label: 'Camps', count: 100 }] },
  divisionFixes: { total: 0, areas: [] },
  copies: [{ clientId: 'c2', name: 'PARLE CO', code: 'PCX', moves: [{ label: 'Camps', count: 3 }], stays: [], total: 3, conflicts: [] }],
  total: 103,
};

describe('FixOldRecordsDialog', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the counts first, then fixes and joins only what was ticked', async () => {
    clientApi.fixOldRecordsPreview.mockResolvedValue({ data: { data: preview } });
    clientApi.fixOldRecords.mockResolvedValue({ data: { data: { ...preview, dryRun: false, total: 103, joined: ['PARLE CO'], failed: 0 } } });
    const onFixed = vi.fn();
    render(<FixOldRecordsDialog client={client} canJoin onClose={() => {}} onFixed={onFixed} />);

    expect(await screen.findByText(/100 records still show an old or differently written name/)).toBeTruthy();
    expect(screen.getByText(/Nothing has been changed yet/)).toBeTruthy();
    expect(clientApi.fixOldRecords).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Fix records' }));

    await waitFor(() => expect(clientApi.fixOldRecords).toHaveBeenCalledWith('c1', { joinClientIds: ['c2'], mappings: [] }));
    expect(await screen.findByText(/103 records corrected, and joined PARLE CO into Parle Co/)).toBeTruthy();
    expect(onFixed).toHaveBeenCalled();
  });

  it('connects camps to the suggested or chosen programme, and never preselects another client’s camps', async () => {
    const group = (key, extra) => ({ key, clientName: 'Parle Co', division: key, method: 'ECG', otherClient: '', count: 5, campIds: ['A1', 'A2', 'A3'], suggestion: null, ...extra });
    const hit = { programId: 'p1', reason: 'spelling' };
    clientApi.fixOldRecordsPreview.mockResolvedValue({ data: { data: {
      ...preview, nameFixes: { total: 0, areas: [] }, copies: [],
      unmapped: {
        total: 15,
        programs: [{ id: 'p1', division: 'Cardio', method: 'ECG' }, { id: 'p2', division: 'Neuro', method: 'ECG' }],
        groups: [group('Cadrio', { suggestion: hit }), group('Wellness'), group('Other', { otherClient: 'Parel Co', suggestion: hit })],
      },
    } } });
    clientApi.fixOldRecords.mockResolvedValue({ data: { data: { total: 9, joined: [], failed: 1, remapFailed: [{ campId: 'A3', error: 'Would duplicate camp B1' }] } } });
    render(<FixOldRecordsDialog client={client} canJoin onClose={() => {}} />);

    expect(await screen.findByText(/15 camps not matching any programme/)).toBeTruthy();
    const [first, second, third] = screen.getAllByRole('combobox', { name: 'Correct programme' });
    expect([first.value, second.value, third.value]).toEqual(['p1', '', '']);
    await userEvent.selectOptions(second, 'p2');
    await userEvent.click(screen.getByRole('button', { name: 'Fix records' }));
    await waitFor(() => expect(clientApi.fixOldRecords).toHaveBeenCalledWith('c1', {
      joinClientIds: [], mappings: [{ key: 'Cadrio', programId: 'p1' }, { key: 'Wellness', programId: 'p2' }],
    }));
    expect(await screen.findByText(/A3 \(Would duplicate camp B1\)/)).toBeTruthy();
  });

  it('says so when there is nothing to fix, and cannot join without access', async () => {
    clientApi.fixOldRecordsPreview.mockResolvedValue({
      data: { data: { ...preview, nameFixes: { total: 0, areas: [] }, copies: [], total: 0 } },
    });
    render(<FixOldRecordsDialog client={client} onClose={() => {}} />);
    expect(await screen.findByText(/Nothing to fix/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Fix records' })).toBeNull();
  });

  it('a copy without join access only offers to ask an administrator', async () => {
    clientApi.fixOldRecordsPreview.mockResolvedValue({ data: { data: preview } });
    render(<FixOldRecordsDialog client={client} onClose={() => {}} />);
    expect(await screen.findByText(/Ask an administrator to join this copy/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
