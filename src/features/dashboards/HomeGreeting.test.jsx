/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import HomeGreeting, { greetingFor } from './HomeGreeting.jsx';

vi.mock('../weather/LocalWeather.jsx', () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const at = (time) => greetingFor(new Date(`2026-12-29T${time}:00+05:30`));

it('follows the hour in India: words, sky, and sun or moon', () => {
  const rows = ['00:30', '05:00', '09:59', '12:00', '16:59', '17:00', '18:29', '18:30', '23:59'].map((t) => {
    const g = at(t);
    return [t, g.words, g.sky, g.isDay ? 'sun' : 'moon'];
  });
  expect(rows).toEqual([
    ['00:30', 'Good evening', 'night', 'moon'],
    ['05:00', 'Good morning', 'morning', 'moon'],
    ['09:59', 'Good morning', 'morning', 'sun'],
    ['12:00', 'Good afternoon', 'day', 'sun'],
    ['16:59', 'Good afternoon', 'evening', 'sun'],
    ['17:00', 'Good evening', 'evening', 'sun'],
    ['18:29', 'Good evening', 'evening', 'sun'],
    ['18:30', 'Good evening', 'evening', 'moon'],
    ['23:59', 'Good evening', 'night', 'moon'],
  ]);
  expect(at('06:00').travelled).toBe(0);
  expect(at('18:30').travelled).toBe(0);
  expect(at('00:15').travelled).toBeCloseTo(0.5);
});

it('greets by name with the date in words', () => {
  vi.useFakeTimers({ now: new Date('2026-12-29T18:00:00+05:30') });
  render(<HomeGreeting name="Ashish" />);
  expect(screen.getByRole('heading').textContent).toBe('Good evening, Ashish');
  expect(screen.getByText('Tuesday, 29 December')).toBeTruthy();
});
