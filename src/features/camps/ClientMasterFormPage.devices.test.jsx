import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { clientMasterApi } from './campOpsApi.js';
import ClientMasterFormPage from './ClientMasterFormPage.jsx';

vi.mock('../../shared/api.js', async (original) => ({ ...(await original()), api: vi.fn() }));
vi.mock('./campOpsApi.js', async (original) => ({
  ...(await original()),
  clientMasterApi: { get: vi.fn(), update: vi.fn(), create: vi.fn(), listByClient: vi.fn(async () => ({ data: { data: [] } })) },
}));
vi.mock('./useCampOpsAuth.js', () => ({ useAuth: () => ({ hasPermission: () => true, isSuperAdmin: () => true }) }));
vi.mock('../finance/commercialOrgMaster.js', async (original) => ({ ...(await original()), fetchCommercialOrgList: vi.fn(async () => []), loadOrgListCache: () => [] }));
vi.mock('./components/ClientOneAccessPanel.jsx', () => ({ ClientOneAccessPanel: () => null }));
vi.mock('./components/ClientMisStatusLine.jsx', () => ({ default: () => null }));

const RECORD = { _id: 'm1', clientId: 'c1', clientName: 'Acme', programName: 'Cardio', campName: 'BMD', campType: 'HCW + Device (Light Device)', campDuration: '4:00', healthcareWorker: ['Technician'] };
const TYPES = [{ _id: 'd1', label: 'Glucometer (MD0001)' }, { _id: 'd2', label: 'BMD Machine (MD0002)' }];
let saved;
let failSave;

beforeEach(() => {
  saved = [{ deviceMasterId: 'd2', deviceMasterName: 'BMD Machine (MD0002)' }];
  failSave = false;
  clientMasterApi.get.mockResolvedValue({ data: { data: RECORD } });
  clientMasterApi.update.mockResolvedValue({ data: { data: RECORD } });
  api.mockImplementation(async (path, options) => {
    if (path === '/device-schedule/device-types') return { data: TYPES };
    if (path === '/device-schedule/programmes/m1/device-requirements') {
      if (options?.method !== 'PUT') return { data: saved };
      if (failSave) throw new Error('No connection.');
      return { data: options.body.requirements };
    }
    return { data: [] };
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const puts = () => api.mock.calls.filter(([, options]) => options?.method === 'PUT');
const summary = () => screen.getByText('Device Type').nextSibling.textContent;

async function pickGlucometer() {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/m/m1']}><Routes><Route path="/m/:id" element={<ClientMasterFormPage />} /></Routes></MemoryRouter>);
  await waitFor(() => expect(summary()).toBe('BMD Machine (MD0002)'));
  const section = screen.getByRole('region', { name: 'Program Configuration' });
  await user.click(within(section).getByRole('button', { name: 'Edit' }));
  await waitFor(() => expect(screen.getByLabelText('Device type').disabled).toBe(false));
  await user.click(screen.getByLabelText('Device type'));
  await user.type(screen.getByLabelText('Search devices...'), 'gluco');
  await user.click(screen.getByRole('checkbox', { name: 'Glucometer (MD0001)' }));
  return { user, section };
}

it('keeps a device picked without pressing Done, saves it with the section and shows it', async () => {
  const { user, section } = await pickGlucometer();
  expect(puts()).toHaveLength(0);
  await user.click(within(section).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(summary()).toBe('BMD Machine (MD0002), Glucometer (MD0001)'));
  expect(puts()).toHaveLength(1);
  expect(puts()[0][1].body).toMatchObject({ clientId: 'c1', requirements: [{ deviceMasterId: 'd2' }, { deviceMasterId: 'd1' }] });
});

it('Cancel puts the saved devices back', async () => {
  const { user, section } = await pickGlucometer();
  await user.click(within(section).getByRole('button', { name: 'Cancel' }));
  expect(summary()).toBe('BMD Machine (MD0002)');
  expect(puts()).toHaveLength(0);
});

it('says so and keeps the choice when the devices cannot be saved', async () => {
  failSave = true;
  const { user, section } = await pickGlucometer();
  await user.click(within(section).getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/Everything except Device type was saved. No connection./)).toBeTruthy();
  failSave = false;
  await user.click(within(section).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(summary()).toContain('Glucometer'));
});
