import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { LightOnly, ThemeProvider, useTheme } from './theme.jsx';

const shown = () => document.documentElement.getAttribute('data-theme');

function Toggle() {
  const { toggleTheme } = useTheme();
  return <button type="button" onClick={toggleTheme}>Toggle</button>;
}

beforeEach(() => localStorage.setItem('tylo-one-theme', 'dark'));
afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

it('keeps a public page light, then returns to the saved dark choice', () => {
  // index.html has already loaded the public page as light.
  document.documentElement.setAttribute('data-theme', 'light');
  const { rerender } = render(<ThemeProvider><LightOnly>Form</LightOnly></ThemeProvider>);
  expect(shown()).toBe('light');
  expect(localStorage.getItem('tylo-one-theme')).toBe('dark');
  rerender(<ThemeProvider>App</ThemeProvider>);
  expect(shown()).toBe('dark');
});

it('still switches theme in the app', () => {
  render(<ThemeProvider><Toggle /></ThemeProvider>);
  expect(shown()).toBe('dark');
  fireEvent.click(screen.getByRole('button'));
  expect(shown()).toBe('light');
  expect(localStorage.getItem('tylo-one-theme')).toBe('light');
});
