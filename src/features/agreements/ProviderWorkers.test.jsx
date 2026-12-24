import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ContactDirectoryPage from './ContactDirectoryPage.jsx';

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({ can: () => true, canDelete: () => true, isSuperAdmin: () => true }),
}));
const api = vi.fn();
vi.mock('../../shared/api.js', () => ({ api: (...args) => api(...args), apiFetch: vi.fn() }));

const RAVI = {
  _id: 'spe:k1:w1', rowType: 'worker', workerId: 'w1', serviceProviderContactId: 'k1', serviceProviderName: 'Kumar',
  name: 'Ravi Sharma', contact: '9822200000', profession: 'Technician', contactCategory: 'Healthcare Worker',
};
const KUMAR = {
  _id: 'k1', rowType: 'provider', name: 'Kumar', contact: '9800000000', state: 'Delhi', staffCount: 40,
  contactCategory: 'Healthcare Worker', resourceType: 'Service Provider', updatedAt: 't1',
  providerEmployees: [{ id: 'w1', name: 'Ravi Sharma', mobile: '9822200000' }],
};
const NO_DETAILS = { dateOfBirth: '', whatsappGreetings: false, pinCode: '', city: '', state: '' };
const sent = (method) => api.mock.calls.filter(([, options]) => options?.method === method);

beforeEach(() => {
  api.mockReset();
  api.mockImplementation(async (path) => {
    if (path.startsWith('/contacts/directory')) return { data: [KUMAR, RAVI], meta: { total: 2, page: 1, pages: 1 } };
    if (path === '/contacts/providers') return { data: [{ _id: 'k1', name: 'Kumar' }] };
    if (path.endsWith('/deletion-check')) return { data: { blockers: [], warnings: [] } };
    if (/state|district|cit|picklist|templates/i.test(path)) return { data: [] };
    return { data: { workerId: 'w2' } };
  });
});
afterEach(cleanup);

async function openPage() {
  render(<MemoryRouter><ContactDirectoryPage embedded /></MemoryRouter>);
  await screen.findByText('Ravi Sharma');
  return userEvent.setup();
}

it('opens only the worker, and saves only the worker', async () => {
  const user = await openPage();
  await user.click(screen.getByText('Ravi Sharma'));
  expect(await screen.findByText('Associated with Kumar')).toBeTruthy();
  const name = screen.getByLabelText('Full Name *');
  await user.clear(name);
  await user.type(name, 'Ravi K');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent('PATCH')).toHaveLength(1));
  expect(sent('PATCH')[0]).toEqual(['/contacts/k1/workers/w1', {
    method: 'PATCH',
    body: {
      name: 'Ravi K', mobile: '9822200000', profession: 'Technician', ...NO_DETAILS,
      expected: { name: 'Ravi Sharma', mobile: '9822200000', profession: 'Technician', ...NO_DETAILS },
    },
  }]);
});

it("the provider's name lists their people, and adding from there chooses that provider", async () => {
  const user = await openPage();
  await user.click(screen.getAllByRole('button', { name: 'Show everyone associated with Kumar' })[0]);
  await waitFor(() => expect(api.mock.lastCall[0]).toContain('providerId=k1'));
  await user.click(screen.getByRole('button', { name: 'Add contact' }));
  await user.type(await screen.findByLabelText('Full Name *'), 'Meena');
  await user.type(screen.getByLabelText('Contact Number *'), '9844400000');
  await user.click(screen.getByRole('button', { name: 'Add to directory' }));
  await waitFor(() => expect(sent('POST')).toHaveLength(1));
  expect(sent('POST')[0]).toEqual(['/contacts/k1/workers', { method: 'POST', body: { name: 'Meena', mobile: '9844400000', profession: '', ...NO_DETAILS } }]);
});

it("saving the provider never sends the list of people", async () => {
  const user = await openPage();
  await user.click(screen.getByText('Kumar', { selector: '.cell-text__main' }));
  expect(await screen.findByText(/40 people are associated with Kumar/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent('PATCH')).toHaveLength(1));
  expect(sent('PATCH')[0][0]).toBe('/contacts/k1');
  expect(sent('PATCH')[0][1].body).not.toHaveProperty('providerEmployees');
  expect(sent('PATCH')[0][1].body).not.toHaveProperty('clearProviderEmployees');
});

it('removing a worker uses the worker address, not the provider record', async () => {
  const user = await openPage();
  await user.click(screen.getByRole('button', { name: 'Actions: Ravi Sharma' }));
  await user.click(within(await screen.findByRole('menu')).getByText('Delete'));
  await user.type(await screen.findByLabelText(/Deletion remark/), 'Left the agency');
  await user.click(screen.getByRole('button', { name: 'Delete contact' }));
  await waitFor(() => expect(sent('POST')).toHaveLength(1));
  expect(sent('POST')[0][0]).toBe('/contacts/k1/workers/w1/delete');
});

it('ticks sit beside the name: single when verified, double when TYLO Certified, none without a certificate', async () => {
  const certificate = { educationalQualificationUrl: '/c.pdf', educationalQie: { indicator: 'green', status: 'verified' } };
  const listed = [
    { ...RAVI, ...certificate },
    { _id: 'a', rowType: 'contact', name: 'Asha', contactCategory: 'Healthcare Worker', tyloCertified: true, ...certificate },
    { _id: 'n', rowType: 'contact', name: 'Neha', contactCategory: 'Healthcare Worker' },
  ];
  api.mockImplementation(async () => ({ data: listed, meta: { total: 3, page: 1, pages: 1 } }));
  await openPage();
  const nameCell = (name) => within(screen.getByText(name).closest('td'));
  expect(nameCell('Ravi Sharma').getByRole('button').getAttribute('aria-label')).toMatch(/^Single tick/);
  expect(nameCell('Asha').getByRole('button').getAttribute('aria-label')).toMatch(/^Double tick/);
  expect(nameCell('Neha').queryByRole('button')).toBeNull();
  expect(screen.queryByText('Certificate')).toBeNull();
});

it("clicking a person's number opens a WhatsApp message to that number, not their panel", async () => {
  const user = await openPage();
  await user.click(screen.getByRole('button', { name: 'WhatsApp Ravi Sharma: 9822200000' }));
  expect((await screen.findByLabelText(/Mobile number/)).value).toBe('9822200000');
  expect(screen.queryByText('Associated with Kumar')).toBeNull();
});

it('a PIN fills city and state; choosing a city fills its state and drops a PIN from another state', async () => {
  const base = api.getMockImplementation();
  api.mockImplementation(async (path, options) => {
    if (path === '/geo/cities?allStates=true') {
      return { data: [{ name: 'Pune', stateName: 'Maharashtra' }, { name: 'Udaipur', stateName: 'Rajasthan' }, { name: 'Udaipur', stateName: 'Tripura' }] };
    }
    if (path === '/geo/pin-codes/lookup/411001') return { resolved: { cityName: 'Pune', stateName: 'Maharashtra' } };
    if (path.startsWith('/geo/pin-codes/lookup/')) return { data: [], resolved: null };
    return base(path, options);
  });
  const user = await openPage();
  await user.click(screen.getByText('Ravi Sharma'));
  const pin = await screen.findByLabelText('PIN Code');
  await user.type(pin, '999999');
  expect(await screen.findByText(/could not find the city for this PIN/)).toBeTruthy();
  await user.clear(pin);
  await user.type(pin, '411001');
  expect(await screen.findByText('Pune, Maharashtra')).toBeTruthy();

  await user.selectOptions(screen.getByLabelText('City'), 'Udaipur, Rajasthan');
  expect(pin.value).toBe('');
  await user.type(screen.getByLabelText('Date of Birth'), '15-08-1995');
  await user.tab();
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent('PATCH')).toHaveLength(1));
  expect(sent('PATCH')[0][1].body).toMatchObject({ pinCode: '', city: 'Udaipur', state: 'Rajasthan', dateOfBirth: '1995-08-15' });
});

describe('paused birthday greetings', () => {
  it('says why beside the tick, until it is ticked again', async () => {
    const { default: PersonalDetailFields } = await import('../../components/PersonalDetailFields.jsx');
    const { rerender } = render(<PersonalDetailFields value={{ dateOfBirth: '', whatsappGreetings: false }} paused="unreachable" onChange={() => {}} />);
    expect(screen.getByText(/could not reach this number/)).toBeTruthy();
    rerender(<PersonalDetailFields value={{ dateOfBirth: '', whatsappGreetings: true }} paused="unreachable" onChange={() => {}} />);
    expect(screen.queryByText(/could not reach this number/)).toBeNull();
  });

  it('marks the number in the list', async () => {
    const { default: ContactLines } = await import('./ContactLines.jsx');
    render(<ContactLines contact={{ name: 'Asha', contact: '9876500001', greetingsPaused: 'unreachable' }} />);
    expect(screen.getByText('Please check number')).toBeTruthy();
  });
});
