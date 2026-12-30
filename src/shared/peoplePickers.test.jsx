import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => vi.fn());
vi.mock('./api.js', () => ({ api }));

import { clearApiCache } from './apiCache.js';
import { fetchDirectoryPeople, invalidateContactsCaches, personOptionLabel } from './contactsApi.js';
import AdaptiveSelect from '../components/ui/AdaptiveSelect.jsx';

afterEach(() => { cleanup(); clearApiCache(); vi.clearAllMocks(); });

describe('lists where a form picks a person', () => {
  it('load everyone, once, and again after Contact Directory changes', async () => {
    api.mockResolvedValue({ data: [{ _id: 'c1', name: 'Asha' }] });
    await fetchDirectoryPeople();
    expect(await fetchDirectoryPeople()).toHaveLength(1);
    expect(api.mock.calls).toEqual([['/contacts/people']]);
    invalidateContactsCaches();
    await fetchDirectoryPeople();
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('name the Service Provider of a worker', () => {
    expect(personOptionLabel({ name: 'Ravi', city: 'Pune', serviceProviderName: 'Kumar Care' })).toBe('Ravi (Kumar Care): Pune');
    expect(personOptionLabel({ name: 'Asha', city: '' })).toBe('Asha');
  });

  it('no form goes back to loading only the first people', () => {
    const src = path.join(process.cwd(), 'src/features');
    for (const file of [
      'assetRequests/AssetRequestsPage.jsx', 'logistics/LogisticsInwardPage.jsx', 'logistics/LogisticsOutwardPage.jsx',
      'logistics/LogisticsMasterPage.jsx', 'movements/MovementsPage.jsx', 'assets/AssetsPage.jsx',
    ]) expect(fs.readFileSync(path.join(src, file), 'utf8'), file).not.toMatch(/fetchContactsList/);
  });

  it('a list of thousands opens a part at a time, and searching finds the last person', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const people = Array.from({ length: 3000 }, (_, i) => `Person ${String(i).padStart(4, '0')}`);
    render(
      <AdaptiveSelect value="" onChange={onChange} aria-label="Contact">
        <option value="">Select contact</option>
        {people.map((name) => <option key={name} value={name}>{name}</option>)}
      </AdaptiveSelect>,
    );
    await user.click(screen.getByLabelText('Contact'));
    expect(screen.getAllByRole('option')).toHaveLength(150);
    expect(screen.getByText('2850 more. Type to search.')).toBeTruthy();
    await user.type(screen.getByLabelText('Contact'), '2999');
    await user.click(screen.getByRole('option', { name: 'Person 2999' }));
    expect(onChange.mock.calls[0][0].target.value).toBe('Person 2999');
  });
});
