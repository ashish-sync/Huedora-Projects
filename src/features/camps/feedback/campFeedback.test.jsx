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
import { CampRecoveryActionsProvider } from '../CampRecoveryActionsContext.jsx';
import { CampRecoveryHeaderActions } from '../components/CampRecoveryHeaderActions.jsx';
import { campApi } from '../campOpsApi.js';

const camp = { doctorName: 'Rao', date: 'Friday, 15 January 2027', bookingId: 'CMP-1' };
const showResults = () => render(<MemoryRouter><CampRecoveryActionsProvider><CampRecoveryHeaderActions exportOnly /><ClientFeedbackPage /></CampRecoveryActionsProvider></MemoryRouter>);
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

  it('shows every answer, searches and exports', async () => {
    vi.spyOn(campApi, 'feedbackResults').mockResolvedValue({ data: { data: {
      asked: 5, answered: 2, averages: { ...ratings, overall: 3.5 },
      responses: [{ id: 'c1', campId: 'CMP-1', campDate: '2027-01-15', clientName: 'Intas', ratings, comment: 'Came late' }],
    } } });
    showResults();
    expect((await screen.findByRole('link', { name: 'CMP-1' })).getAttribute('href')).toBe('/camp-one/manage/c1/edit');
    fireEvent.click(screen.getByLabelText('Select CMP-1'));
    expect(screen.getByRole('button', { name: 'Export (1)' })).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      '', 'Camp ID', 'Camp Reference', 'Punctuality', 'Behavior & Grooming', 'Knowledge & Skill', 'Equipment & Supplies', 'Overall Experience', 'Comment',
    ]);

    // The download has the same search and dates as the screen.
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' Asha ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    const filters = { search: 'Asha', dateFrom: '', dateTo: '' };
    await waitFor(() => expect(campApi.feedbackResults).toHaveBeenLastCalledWith(filters));
    const download = vi.spyOn(campApi, 'downloadFeedback').mockRejectedValue(new Error('Try later'));
    const button = screen.getByRole('button', { name: 'Export' });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(download).toHaveBeenCalledWith(filters, undefined);
    expect(await screen.findByText('Try later')).toBeTruthy();
  });

  it('evaluates a rating below 4 without changing the stars', async () => {
    const answer = { id: 'c1', campId: 'CMP-1', campDate: '2027-01-15', hcwName: 'Asha', ratings: { ...ratings, punctuality: 3 }, comment: '', arrival: { startTime: '10:30', inTime: '10:20', minutes: -10 } };
    vi.spyOn(campApi, 'feedbackResults').mockResolvedValue({ data: { data: { asked: 1, answered: 1, averages: { ...ratings, overall: 4 }, responses: [answer] } } });
    const save = vi.spyOn(campApi, 'evaluateFeedback').mockResolvedValue({ data: { data: { id: 'c1', evaluations: { punctuality: { result: 'notValid', note: 'Reached early' } } } } });
    showResults();
    const cell = await screen.findByRole('button', { name: /^Punctuality 3, not evaluated/ });
    expect(screen.queryByRole('button', { name: /^Overall Experience/ })).toBeNull();
    fireEvent.click(cell);
    expect(screen.getByText(/10 minutes early/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Not valid/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/say why/);
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason (required)'), { target: { value: 'Reached early' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: /^Punctuality 3, Not valid/ })).toBeTruthy();
    expect(save).toHaveBeenCalledWith('c1', { rating: 'punctuality', result: 'notValid', note: 'Reached early' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists and exports camps by whether their ratings below 4 are evaluated', async () => {
    const good = { punctuality: 5, behaviour: 5, knowledge: 4, equipment: 5, overall: 5 };
    const done = { result: 'valid', note: '' };
    const camp = (id, over, evaluations = {}) => ({ id, campId: `CMP-${id}`, campDate: '2027-01-15', ratings: { ...good, ...over }, comment: '', evaluations });
    vi.spyOn(campApi, 'feedbackResults').mockResolvedValue({ data: { data: { asked: 5, answered: 4, averages: good, responses: [
      camp('1', {}), camp('2', { punctuality: 3 }), camp('3', { overall: 2 }, { overall: done }), camp('4', { overall: 2, equipment: 1 }, { overall: done }),
    ] } } });
    vi.spyOn(campApi, 'evaluateFeedback').mockResolvedValue({ data: { data: { id: '2', evaluations: { punctuality: done } } } });
    const download = vi.spyOn(campApi, 'downloadFeedback').mockResolvedValue();
    showResults();
    const listed = () => screen.queryAllByRole('link', { name: /^CMP-/ }).map((link) => link.textContent);
    const choose = (value) => fireEvent.change(screen.getByRole('combobox', { name: 'Evaluation' }), { target: { value } });
    await screen.findByRole('link', { name: 'CMP-1' });
    choose('evaluated');
    expect(listed()).toEqual(['CMP-3']);
    choose('notEvaluated');
    expect(listed()).toEqual(['CMP-2', 'CMP-4']);
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(download).toHaveBeenCalledWith({ search: '', dateFrom: '', dateTo: '' }, ['2', '4']);
    fireEvent.click(screen.getByRole('button', { name: /^Punctuality 3/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^Valid/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(listed()).toEqual(['CMP-4']));
    choose('evaluated');
    expect(listed()).toEqual(['CMP-2', 'CMP-3']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(listed()).toHaveLength(4));
  });

  it('opens a long comment in full under its row', async () => {
    const long = 'The worker was late. '.repeat(20).trim();
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function height() { return this.textContent === long ? 200 : 0; });
    vi.spyOn(campApi, 'feedbackResults').mockResolvedValue({ data: { data: { asked: 2, answered: 2, averages: { ...ratings, overall: 4 }, responses: [
      { id: 'c1', campId: 'CMP-1', campDate: '2027-01-15', ratings, comment: long }, { id: 'c2', campId: 'CMP-2', campDate: '2027-01-15', ratings, comment: 'Good' },
    ] } } });
    showResults();
    const more = await screen.findByRole('button', { name: 'Read more, comment for CMP-1' });
    expect(screen.queryByRole('button', { name: /comment for CMP-2/ })).toBeNull();
    expect(screen.getAllByText(long)).toHaveLength(1);
    fireEvent.click(more);
    expect(screen.getAllByText(long)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Show less, comment for CMP-1' }));
    expect(screen.getAllByText(long)).toHaveLength(1);
  });

  it('loads nothing for people who are not Admins', () => {
    access.admin = false;
    const load = vi.spyOn(campApi, 'feedbackResults');
    showResults();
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
