import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LogisticsHubPage from './LogisticsHubPage.jsx';
import { INDIA_STATE_SHAPES } from '../../shared/indiaStatesMap.js';
import { indiaStateKey } from '../../shared/indiaStateKey.js';

const api = vi.fn();
vi.mock('../../shared/api.js', () => ({ api: (...args) => api(...args) }));

const DATA = {
  filters: { months: [], inventoryTypes: [], hcws: [] },
  kpis: { outwardQty: 12 },
  byCity: [
    { city: 'Pune', state: 'Maharashtra', qty: 8, amount: 800 },
    { city: 'Chennai', state: 'Tamil Nadu', qty: 4, amount: 400 },
  ],
  byState: [
    { key: 'maharashtra', qty: 8, amount: 800 },
    { key: 'tamil-nadu', qty: 4, amount: 400 },
  ],
  routes: [],
  byInventoryType: [],
};

describe('Movement One Locations & routes map', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockResolvedValue({ data: DATA });
  });
  afterEach(cleanup);

  it('draws every map region with an official-boundary attribution', async () => {
    render(<LogisticsHubPage />);
    expect(await screen.findByRole('button', { name: /^Maharashtra: 8\./ })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Click to filter/ }).length).toBe(INDIA_STATE_SHAPES.length);
    expect(screen.getByText(/Survey of India via DataMeet/)).toBeTruthy();
  });

  it('clicking a state filters the dashboard, clicking again clears it', async () => {
    const user = userEvent.setup();
    render(<LogisticsHubPage />);
    const state = await screen.findByRole('button', { name: /^Maharashtra: 8\./ });

    await user.click(state);
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('/logistics/dashboard?state=maharashtra'));
    expect(screen.getByText(/Filtered to/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /^Maharashtra: 8\. Click to clear/ }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('/logistics/dashboard'));
    expect(screen.queryByText(/Filtered to/)).toBeNull();
  });
});

describe('indiaStateKey (client copy)', () => {
  it('matches every map region key', () => {
    for (const shape of INDIA_STATE_SHAPES) expect(indiaStateKey(shape.key)).toBe(shape.key);
    expect(indiaStateKey('Ladakh')).toBe('jammu-kashmir-ladakh');
    expect(indiaStateKey('Orissa')).toBe('odisha');
  });
});
