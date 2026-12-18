import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  joinDateTimeLocal,
  splitDateTimeLocal,
  StdDateInput,
  StdTimeInput,
} from './StdDateTimeInputs.jsx';

describe('StdDateInput', () => {
  it('shows DD-MM-YYYY and emits native YYYY-MM-DD through e.target.value', () => {
    const onChange = vi.fn();
    render(<StdDateInput value="2026-12-18" onChange={onChange} aria-label="PO date" />);
    const display = screen.getByDisplayValue('18-12-2026');
    fireEvent.change(display, { target: { value: '25-12-2026' } });
    fireEvent.blur(display);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target.value).toBe('2026-12-25');
  });
});

describe('StdTimeInput', () => {
  it('shows hh:mm AM/PM for a 24-hour value', () => {
    render(<StdTimeInput value="14:30" onChange={() => {}} />);
    expect(screen.getByText('02:30 PM')).toBeTruthy();
  });
});

describe('datetime-local helpers', () => {
  it('splits and joins native values', () => {
    expect(splitDateTimeLocal('2026-12-18T14:30')).toEqual({ date: '2026-12-18', time: '14:30' });
    expect(joinDateTimeLocal('2026-12-18', '09:05')).toBe('2026-12-18T09:05');
    expect(joinDateTimeLocal('', '09:05')).toBe('');
  });
});
