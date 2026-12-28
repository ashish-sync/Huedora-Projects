import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import AccessCheckPanel from './AccessCheckPanel.jsx';

afterEach(cleanup);
const show = (gaps, onOpenPerson = () => {}) => render(<MemoryRouter><AccessCheckPanel gaps={gaps} onOpenPerson={onOpenPerson} /></MemoryRouter>);

it('opens the person or the program that needs fixing', async () => {
  const onOpenPerson = vi.fn();
  show({
    total: 2, adminsSeeingNothing: [],
    noManager: [{ id: 'u1', name: 'Ramesh', designation: 'Camp Coordinator', reason: 'No reporting manager' }],
    programs: [{ id: 'm1', name: 'Demo Pharma, Cardio, BMD', reason: 'Nobody assigned' }],
  }, onOpenPerson);
  await userEvent.click(screen.getByRole('button', { name: /Ramesh/ }));
  expect(onOpenPerson).toHaveBeenCalledWith('u1');
  expect(screen.getByRole('link', { name: /Demo Pharma/ }).getAttribute('href')).toMatch(/client-masters\/m1\/edit$/);
  expect(screen.getByText('Every Admin has programs of their own or in their team.')).toBeTruthy();
});

it('says when nothing is missing', () => {
  show({ total: 0, noManager: [], adminsSeeingNothing: [], programs: [] });
  expect(screen.getByText(/Everyone has a manager/)).toBeTruthy();
});
