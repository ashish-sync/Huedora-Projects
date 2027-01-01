// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocationCascade from './LocationCascade.jsx';

const KNOWN = { stateId: 's1', stateName: 'Maharashtra', districtId: 'd1', districtName: 'Pune' };
vi.mock('../../shared/api.js', () => ({
  api: vi.fn(async (url) => {
    if (url.startsWith('/geo/states')) return { data: [{ _id: 's1', name: 'Maharashtra' }, { _id: 's2', name: 'Goa' }] };
    if (url.startsWith('/geo/districts')) return { data: [{ _id: 'd1', name: 'Pune' }] };
    if (url.endsWith('/lookup/411001')) return { resolved: KNOWN };
    return { data: [] };
  }),
}));

function Form({ initial }) {
  const [value, setValue] = useState(initial);
  return <LocationCascade required pinFirst pinInputOnly showCity={false} value={value} onChange={setValue} />;
}

afterEach(cleanup);

it('keeps the state open to correct when the PIN is new', async () => {
  render(<Form initial={{ pinCode: '999123', stateId: 's1', state: 'Maharashtra' }} />);
  await screen.findByText('PIN 999123 was not found in Pin Code Master');
  expect(screen.queryByText('State * (auto)')).toBeNull();
  expect(screen.getByLabelText('State').disabled).toBe(false);
});

it('fills and locks the state from a PIN already in the master', async () => {
  render(<Form initial={{ pinCode: '' }} />);
  await userEvent.type(screen.getByPlaceholderText('Enter 6-digit PIN'), '411001');
  await screen.findByText('State * (auto)');
  await waitFor(() => expect(screen.getByLabelText('State').disabled).toBe(true));
});
