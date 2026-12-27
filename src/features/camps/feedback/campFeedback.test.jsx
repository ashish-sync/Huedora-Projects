import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CampFeedbackPage from './CampFeedbackPage.jsx';
import { CampFeedbackCard } from './CampFeedbackCard.jsx';
import ClientFeedbackPage from './ClientFeedbackPage.jsx';
import { FeedbackCheckNotice } from './FeedbackCheckNotice.jsx';
const access = vi.hoisted(() => ({ admin: true }));
vi.mock('../useCampOpsAuth.js', () => ({ useCampOpsAuth: () => ({ canSeeClientFeedback: () => access.admin }) }));
import { RATINGS } from './feedbackRatings.js';
import { LowRatingNotice } from './LowRatingNotice.jsx';
import { campFeedbackApi } from '../executor/campExecuteApi.js';
import { campApi } from '../campOpsApi.js';

const camp = { doctorName: 'Rao', date: 'Friday, 15 January 2027', bookingId: 'CMP-1' };
const open = () => render(<MemoryRouter initialEntries={['/f/abc']}><Routes><Route path="/f/:token" element={<CampFeedbackPage />} /></Routes></MemoryRouter>);
const rate = (label, name) => fireEvent.click(within(screen.getByRole('group', { name: label })).getByRole('radio', { name }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('feedback form', () => {
  it('shows the camp and sends five ratings', async () => {
    vi.spyOn(campFeedbackApi, 'load').mockResolvedValue({ status: 'open', camp });
    const submit = vi.spyOn(campFeedbackApi, 'submit').mockResolvedValue({ status: 'answered', camp });
    open();
    expect(await screen.findByText('Dr. Rao')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    expect(screen.getAllByText('Please choose a rating.')).toHaveLength(5);
    expect(submit).not.toHaveBeenCalled();
    for (const { label } of RATINGS) rate(label, '4 stars, Good');
    rate('Punctuality', '1 star, Very poor');
    fireEvent.change(screen.getByLabelText('Comment (optional)'), { target: { value: 'Late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    expect(await screen.findByText(/Your feedback has been sent/)).toBeTruthy();
    expect(submit).toHaveBeenCalledWith('abc', { ratings: { punctuality: 1, behaviour: 4, knowledge: 4, equipment: 4, overall: 4 }, comment: 'Late', name: '' });
  });

  it('keeps the answers when sending fails', async () => {
    vi.spyOn(campFeedbackApi, 'load').mockResolvedValue({ status: 'open', camp });
    vi.spyOn(campFeedbackApi, 'submit').mockRejectedValue(new Error('No internet. Check your connection and try again.'));
    open();
    await screen.findByText('Dr. Rao');
    for (const { label } of RATINGS) rate(label, '5 stars, Excellent');
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    expect(await screen.findByText(/No internet/)).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Punctuality' })).getByRole('radio', { name: '5 stars, Excellent' }).checked).toBe(true);
  });

  it('shows no form for an answered or expired link', async () => {
    vi.spyOn(campFeedbackApi, 'load').mockResolvedValueOnce({ status: 'answered', camp }).mockRejectedValueOnce(new Error('This feedback link has expired. It worked for 7 days.'));
    open();
    expect(await screen.findByText(/already been given/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    open();
    expect((await screen.findByRole('alert')).textContent).toMatch(/expired/);
  });
});

describe('for staff', () => {
  const ratings = { punctuality: 2, behaviour: 4, knowledge: 4, equipment: 5, overall: 4 };

  it('shows the answer on the camp, or that there is none yet', async () => {
    vi.spyOn(campApi, 'feedback')
      .mockResolvedValueOnce({ data: { data: { status: 'answered', ratings, comment: 'Came late', contactName: 'Vikram', submittedAt: '2027-01-16T06:00:00.000Z' } } })
      .mockResolvedValueOnce({ data: { data: { status: 'open', requestedAt: '2027-01-16T06:00:00.000Z', expiresAt: '2099-01-01T00:00:00.000Z' } } })
      .mockResolvedValueOnce({ data: { data: null } });
    render(<CampFeedbackCard campId="c1" />);
    expect((await screen.findByText('2 stars')).className).toBe('is-low');
    expect(screen.getByText('“Came late”')).toBeTruthy();
    cleanup();
    render(<CampFeedbackCard campId="c1" />);
    expect(await screen.findByText(/No answer yet/)).toBeTruthy();
    cleanup();
    const { container } = render(<CampFeedbackCard campId="c1" />);
    await waitFor(() => expect(campApi.feedback).toHaveBeenCalledTimes(3));
    expect(container.textContent).toBe('');
  });

  it('asks how an unclear camp went', async () => {
    const call = vi.spyOn(campApi, 'feedbackCheck').mockResolvedValue({ data: { data: { _id: 'c1' } } });
    const onSettled = vi.fn();
    render(<FeedbackCheckNotice camp={{ feedbackCheckReason: 'HCW left 45 minutes early, with no problem recorded' }} campId="c1" onSettled={onSettled} />);
    expect(screen.getByText(/HCW left 45 minutes early/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Had a problem' }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith({ _id: 'c1' }));
    expect(call).toHaveBeenCalledWith('c1', 'problem');
  });

  it('shows every answer, then averages', async () => {
    const group = (name) => [{ key: name, name, responses: 2, averages: { ...ratings, overall: 3.5 } }];
    vi.spyOn(campApi, 'feedbackResults').mockResolvedValue({ data: { data: {
      clients: ['Intas', 'Sun'], asked: 5, answered: 2, averages: { ...ratings, overall: 3.5 }, byHcw: group('Asha Patil'), byClient: group('Intas'), byProgramme: group('Intas · Aleron'),
      responses: [{ id: 'c1', campId: 'CMP-1', campDate: '2027-01-15', clientName: 'Intas', ratings, comment: 'Came late' }],
    } } });
    render(<MemoryRouter><ClientFeedbackPage /></MemoryRouter>);
    expect((await screen.findByRole('link', { name: 'CMP-1' })).getAttribute('href')).toBe('/camp-one/manage/c1/edit');
    fireEvent.click(screen.getByRole('button', { name: 'HCW-wise' }));
    expect(screen.getByText('Asha Patil')).toBeTruthy();
    expect(screen.getAllByText('3.5').length).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Programme-wise' }));
    expect(screen.getByText('Intas · Aleron')).toBeTruthy();

    // The download has the same dates and client as the screen.
    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'Intas' } });
    await waitFor(() => expect(campApi.feedbackResults).toHaveBeenLastCalledWith({ dateFrom: '', dateTo: '', client: 'Intas' }));
    const download = vi.spyOn(campApi, 'downloadFeedback').mockRejectedValue(new Error('Try later'));
    const button = screen.getByRole('button', { name: 'Download Excel' });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(download).toHaveBeenCalledWith({ dateFrom: '', dateTo: '', client: 'Intas' });
    expect(await screen.findByText('Try later')).toBeTruthy();
  });

  it('loads nothing for people who are not Admins', () => {
    access.admin = false;
    const load = vi.spyOn(campApi, 'feedbackResults');
    render(<MemoryRouter><ClientFeedbackPage /></MemoryRouter>);
    expect(screen.getByText(/do not have access/)).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
    access.admin = true;
  });

  it('warns on a new camp when the doctor’s last rating was low', () => {
    render(<MemoryRouter><LowRatingNotice last={{ feedbackId: 'c0', campId: 'CMP-0', campDate: '2027-01-10', what: 'Punctuality 2 stars' }} /></MemoryRouter>);
    expect(screen.getByText(/Punctuality 2 stars/)).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/camp-one/manage/c0/edit');
  });
});
