import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DateInput } from './DateInput.jsx';

describe('DateInput calendar', () => {
  afterEach(() => cleanup());

  it('exposes a tappable native date input over the calendar icon', () => {
    render(<DateInput label="Camp Date" value="" onChange={vi.fn()} />);

    const picker = screen.getByLabelText('Open calendar for Camp Date');
    expect(picker).toBeTruthy();
    expect(picker.getAttribute('type')).toBe('date');
    expect(picker.getAttribute('aria-hidden')).toBeNull();
    expect(picker.className).toContain('date-input-native');
  });

  it('commits the native date value', () => {
    const onChange = vi.fn();
    render(<DateInput label="Camp Date" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('Open calendar for Camp Date'), {
      target: { value: '2026-11-02' },
    });
    expect(onChange).toHaveBeenCalledWith('2026-11-02');
  });

  it.each([['27122026', '2026-12-27'], ['271226', '2026-12-27'], ['27-12-2026', '2026-12-27']])('reads %s typed by hand', (typed, saved) => {
    const onChange = vi.fn();
    render(<DateInput label="Camp Date" value="" onChange={onChange} />);
    const box = screen.getByLabelText('Camp Date');
    fireEvent.change(box, { target: { value: typed } });
    fireEvent.blur(box);
    expect(onChange).toHaveBeenCalledWith(saved);
    expect(box.value).toBe('27-12-2026');
  });

  it.each(['32132026', '31022026', 'soon'])('never saves %s, which is not a date', (typed) => {
    const onChange = vi.fn();
    render(<DateInput label="Camp Date" value="2026-11-02" onChange={onChange} />);
    const box = screen.getByLabelText('Camp Date');
    fireEvent.change(box, { target: { value: typed } });
    fireEvent.blur(box);
    expect(onChange).not.toHaveBeenCalled();
    expect(box.value).toBe('02-11-2026');
  });

  it('keeps hideLabel aria-label unique from the calendar overlay', () => {
    render(
      <DateInput hideLabel aria-label="From date" placeholder="From" value="" onChange={vi.fn()} />,
    );

    expect(screen.getByLabelText('From date')).toBeTruthy();
    expect(screen.getByLabelText('Open calendar for From date')).toBeTruthy();
    expect(screen.getByPlaceholderText('From')).toBeTruthy();
  });
});
