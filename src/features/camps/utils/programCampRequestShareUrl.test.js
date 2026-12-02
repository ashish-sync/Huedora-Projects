import { describe, expect, it } from 'vitest';
import { resolveProgramCampRequestShareUrl } from './programCampRequestShareUrl.js';

describe('resolveProgramCampRequestShareUrl', () => {
  it('prefers the absolute server URL over a localhost browser origin', () => {
    expect(resolveProgramCampRequestShareUrl(
      {
        data: {
          data: {
            url: 'https://qa.example/c/abc123',
            path: '/c/abc123',
            token: 'abc123',
          },
        },
      },
      'http://localhost:3000',
    )).toBe('https://qa.example/c/abc123');
  });

  it('prefers the replacement server URL over localhost', () => {
    expect(resolveProgramCampRequestShareUrl(
      {
        data: {
          url: 'https://qa.example/c/new456',
          path: '/c/new456',
          token: 'new456',
        },
      },
      'http://localhost:3000',
    )).toBe('https://qa.example/c/new456');
  });

  it('falls back to browser origin only for comma-joined server urls', () => {
    expect(resolveProgramCampRequestShareUrl(
      {
        url: 'http://localhost:3000,https://qa.example/c/abc123',
        path: '/c/abc123',
        token: 'abc123',
      },
      'https://qa.example',
    )).toBe('https://qa.example/c/abc123');
  });
});
