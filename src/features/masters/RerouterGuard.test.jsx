import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RerouterGuard from './RerouterGuard.jsx';

describe('RerouterGuard', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('applies a same-origin destination from the server resolve API', async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          matched: true,
          destinationUrl: '/c/new-token?kept=1',
        },
      }),
    });

    render(
      <MemoryRouter initialEntries={['/c/old-token?kept=1']}>
        <RerouterGuard>
          <Routes>
            <Route path="/c/:token" element={<div>Camp request</div>} />
          </Routes>
        </RerouterGuard>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
      const calledUrl = String(fetch.mock.calls[0][0] || '');
      expect(calledUrl).toMatch(/\/rerouter\/resolve\?/);
      expect(calledUrl).toMatch(/path=%2Fc%2Fold-token/);
    });
  });

  it('skips resolve checks on Master One routes', async () => {
    render(
      <MemoryRouter initialEntries={['/master-one?scope=document&entity=system-config']}>
        <RerouterGuard>
          <div>Master</div>
        </RerouterGuard>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  it('does not re-query when a miss is already cached for the tab', async () => {
    sessionStorage.setItem('tylo_reroute_miss:/c/old-token', String(Date.now()));
    render(
      <MemoryRouter initialEntries={['/c/old-token']}>
        <RerouterGuard>
          <div>Camp request</div>
        </RerouterGuard>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(fetch).not.toHaveBeenCalled();
    });
  });
});
