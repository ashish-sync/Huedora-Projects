import { describe, expect, it, vi } from 'vitest';
import { handleStaleChunk } from './staleChunkReload.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

describe('handleStaleChunk', () => {
  it('reloads once, then lets the error show if it happens again straight away', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const event = { preventDefault: vi.fn() };
    expect(handleStaleChunk(event, { storage, reload, now: 1_000 })).toBe(true);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(handleStaleChunk(event, { storage, reload, now: 5_000 })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads again after the guard time (a later deploy)', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    handleStaleChunk({}, { storage, reload, now: 1_000 });
    handleStaleChunk({}, { storage, reload, now: 1_000 + 60_000 });
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
