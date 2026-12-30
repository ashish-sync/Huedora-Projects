import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FormReopenNotice } from './FormReopenNotice.jsx';
import { campApi } from '../campOpsApi.js';

const camp = { executorFormStatus: 'submitted', executorSubmittedAt: '2026-12-29T09:00:00.000Z', executionDocuments: [{ docType: 'gps_selfie' }] };
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Reopen form' }));
const confirm = () => screen.getAllByRole('button', { name: 'Reopen form' }).at(-1);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('FormReopenNotice', () => {
  it('needs a reason, then reopens', async () => {
    const saved = { executorFormStatus: 'draft' };
    const call = vi.spyOn(campApi, 'reopenActivityForm').mockResolvedValue({ data: { data: { camp: saved, sameLink: true } } });
    const onReopened = vi.fn();
    render(<FormReopenNotice camp={camp} campId="c1" onReopened={onReopened} />);
    open();
    expect(confirm().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: ' Wrong patient count ' } });
    fireEvent.click(confirm());
    await waitFor(() => expect(onReopened).toHaveBeenCalledWith(saved));
    expect(call).toHaveBeenCalledWith('c1', 'Wrong patient count');
  });

  it('says when the selfie is missing and suggests that reason', () => {
    render(<FormReopenNotice camp={{ ...camp, executionDocuments: [{ docType: 'gps_selfie_out' }] }} campId="c1" onReopened={vi.fn()} />);
    expect(screen.getByText(/GPS Selfie is missing: add it below/)).toBeTruthy();
    open();
    expect(screen.getByLabelText(/Reason/).value).toMatch(/selfie is missing/i);
  });

  it('shows why it could not be reopened', async () => {
    vi.spyOn(campApi, 'reopenActivityForm').mockRejectedValue(new Error('This camp is already complete'));
    render(<FormReopenNotice camp={{ ...camp, executionDocuments: [] }} campId="c1" onReopened={vi.fn()} />);
    open();
    fireEvent.click(confirm());
    expect(await screen.findByText('This camp is already complete')).toBeTruthy();
  });

  it('shows the last reopening, and no button to someone who cannot edit', () => {
    render(<FormReopenNotice camp={{ executorFormStatus: 'draft', executorFormReopens: [{ at: '2026-12-29T10:00:00.000Z', byEmail: 'a@demo.test', reason: 'Selfie missing' }] }} campId="c1" onReopened={vi.fn()} />);
    expect(screen.getByText(/by a@demo.test: “Selfie missing”/)).toBeTruthy();
    cleanup();
    render(<FormReopenNotice camp={camp} campId="c1" disabled onReopened={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
