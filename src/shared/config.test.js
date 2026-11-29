/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('shared config', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('resolves signed file API URLs against api.tylo.systems on production host', async () => {
    Object.defineProperty(window, 'location', {
      value: { hostname: 'tylo.systems' },
      configurable: true,
    });
    const { apiUrl } = await import('./config.js');

    expect(apiUrl('/api/v1/files/signed?token=abc')).toBe(
      'https://api.tylo.systems/api/v1/files/signed?token=abc'
    );
  });
});
