import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZenPending, ZEN_PENDING_STAGES } from './ZenMessageList.jsx';

describe('ZenPending', () => {
  afterEach(() => vi.useRealTimers());

  it('acknowledges at once and only says it is slow when it really is', () => {
    vi.useFakeTimers();
    render(<ZenPending />);
    expect(screen.getByText(ZEN_PENDING_STAGES[0].text)).toBeTruthy();
    act(() => vi.advanceTimersByTime(4900));
    expect(screen.getByText(ZEN_PENDING_STAGES[0].text)).toBeTruthy();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByText(ZEN_PENDING_STAGES[1].text)).toBeTruthy();
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText(ZEN_PENDING_STAGES[2].text)).toBeTruthy();
  });
});
