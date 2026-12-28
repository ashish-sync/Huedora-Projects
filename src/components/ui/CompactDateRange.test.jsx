import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import CompactDateRange from './CompactDateRange.jsx';

afterEach(cleanup);

describe('CompactDateRange', () => {
  it('passes on typed dates, Apply and reset', () => {
    const on = { onFromChange: vi.fn(), onToChange: vi.fn(), onApply: vi.fn(), onClear: vi.fn() };
    render(<CompactDateRange from="2026-12-01" to="2026-12-31" {...on} />);
    const from = screen.getByLabelText('From date');
    expect(from.value).toBe('01-12-2026');
    fireEvent.change(from, { target: { value: '05-12-2026' } });
    fireEvent.blur(from);
    expect(on.onFromChange).toHaveBeenCalledWith('2026-12-05');
    fireEvent.click(screen.getByLabelText('Apply date range'));
    fireEvent.click(screen.getByLabelText('Reset date range'));
    expect(on.onApply).toHaveBeenCalledTimes(1);
    expect(on.onClear).toHaveBeenCalledTimes(1);
  });

  it('cannot apply half a range', () => {
    render(<CompactDateRange from="2026-12-01" to="" />);
    expect(screen.getByLabelText('Apply date range').disabled).toBe(true);
  });
});
