import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import RolePermissionMasterPage, { draftFingerprints } from './RolePermissionMasterPage.jsx';

const api = vi.fn();
const downloadExcel = vi.fn();

vi.mock('../../shared/api.js', () => ({
  api: (...args) => api(...args),
  downloadExcel: (...args) => downloadExcel(...args),
}));

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => ({
    can: () => true,
    isSuperAdmin: () => true,
    refreshMe: vi.fn(),
    user: { id: 'u1', fullName: 'Priya Sharma', systemRole: 'Super Admin' },
  }),
}));

const MOCK_ROLES = [
  { _id: 'r_admin', name: 'Admin', permissions: ['*'] },
  { _id: 'r_coord', name: 'Camp Coordinator', permissions: ['camp_ops:read', 'camp_ops:write'] },
];

const MOCK_MODULES = [
  {
    id: 'camps',
    label: 'Camp One',
    description: 'Camp scheduling and lifecycle management',
    actions: {
      view: ['camp_ops:read'],
      add: ['camp_ops:write'],
    },
  },
  {
    id: 'finance',
    label: 'Finance One',
    description: 'Invoices, vendor bills, and settlements',
    actions: {
      view: ['finance:read'],
      pay: ['finance:pay'],
    },
  },
];

const MOCK_USERS = [
  {
    id: 'u1',
    fullName: 'Priya Sharma',
    email: 'priya@tylo.test',
    username: 'priya',
    designation: 'Camp Coordinator',
    systemRole: 'User',
    isActive: true,
    roles: [{ id: 'r_coord', name: 'Camp Coordinator' }],
    permissions: ['camp_ops:read', 'camp_ops:write'],
  },
  {
    id: 'u2',
    fullName: 'Aarav Patel',
    email: 'aarav@tylo.test',
    username: 'aarav',
    designation: 'Business Head',
    systemRole: 'Admin',
    isActive: false,
    roles: [],
    permissions: [],
  },
];

describe('RolePermissionMasterPage Access Control', () => {
  beforeEach(() => {
    api.mockImplementation(async (path) => {
      const p = String(path);
      if (p.startsWith('/users/roles')) return { data: MOCK_ROLES };
      if (p.startsWith('/users/permissions')) return { data: { modules: MOCK_MODULES } };
      if (p.startsWith('/users/designations')) {
        return {
          data: [
            'Business Head',
            'Camp Coordinator',
            'Ops. Manager',
            'Ops. Support Team',
            'Team Leader',
          ],
          accessTemplates: {},
        };
      }
      if (p.startsWith('/users/hierarchy')) {
        return {
          data: {
            tree: [{ id: 'u1', fullName: 'Priya Sharma', email: 'priya@tylo.test', directReports: [] }],
            people: MOCK_USERS,
          },
        };
      }
      if (p.startsWith('/users?')) return { data: MOCK_USERS };
      return { data: {} };
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the shift someone has, and saves a new one', async () => {
    const person = { ...MOCK_USERS[0], shift: 'A' };
    const mocked = api.getMockImplementation();
    api.mockImplementation(async (path, options) => {
      if (options?.method === 'PATCH') return { data: { ...person, ...options.body } };
      return String(path).startsWith('/users?') ? { data: [person] } : mocked(path, options);
    });
    const user = userEvent.setup();
    render(<MemoryRouter><RolePermissionMasterPage /></MemoryRouter>);
    await screen.findByText('Priya Sharma (you)');
    const shift = await screen.findByRole('combobox', { name: 'Shift starts' });
    // The person's details arrive after the list; on a slow machine the box shows "Not set" first.
    await waitFor(() => expect(shift.selectedOptions[0].textContent).toBe('09:00 AM'));
    await user.selectOptions(shift, '10:00 AM');
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/users/u1', expect.objectContaining({ method: 'PATCH', body: expect.objectContaining({ shift: 'C' }) })));
  });

  it('renders Access Control with directory, KPIs, and App access', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Access Control' })).toBeTruthy();
    expect(screen.getByText('People Directory')).toBeTruthy();
    expect(screen.getByText('Priya Sharma (you)')).toBeTruthy();
    expect(screen.getByText('Aarav Patel')).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Access' }));
    expect(screen.getByRole('heading', { name: 'App access' })).toBeTruthy();
    expect(screen.getByText('Camp One')).toBeTruthy();
    expect(screen.getByText('Finance One')).toBeTruthy();
    expect(screen.getByText('Admin all Access')).toBeTruthy();
  });

  it('shows only the rights each app has, marks edits, and saves exactly what is ticked', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><RolePermissionMasterPage /></MemoryRouter>);
    await screen.findByText('Priya Sharma (you)');
    await user.click(screen.getByRole('tab', { name: 'Access' }));
    await screen.findByText('Full access');
    const finance = screen.getByText('Finance One').closest('li');
    expect(within(finance).getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'View access for Finance One', 'Pay access for Finance One',
    ]);
    expect(within(finance).getByText('No access')).toBeTruthy();

    await user.click(within(finance).getByLabelText('View access for Finance One'));
    expect(within(finance).getByText('1 of 2')).toBeTruthy();
    expect(screen.getAllByText('Edited')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Clear all access for Camp One' }));
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/users/u1', expect.objectContaining({ method: 'PATCH', body: expect.objectContaining({ grantedPermissions: ['finance:read'] }) })));
  });

  it('hides the app list while someone has all access', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><RolePermissionMasterPage /></MemoryRouter>);
    await screen.findByText('Priya Sharma (you)');
    await user.click(screen.getByRole('tab', { name: 'Access' }));
    await user.click(screen.getByRole('checkbox', { name: /Admin all Access/ }));
    expect(screen.queryByText('Finance One')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByText('Finance One')).toBeTruthy();
  });

  it('filters people using the directory search box', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    const searchInput = await screen.findByLabelText('Search people');
    await user.type(searchInput, 'Aarav');

    expect(screen.getByText('Aarav Patel')).toBeTruthy();
    expect(screen.queryByText('Priya Sharma (you)')).toBeNull();
  });

  it('switches the active editing user when clicked in directory', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    await screen.findByText('Priya Sharma (you)');
    const aaravBtn = screen.getByRole('button', { name: /Aarav Patel/i });
    await user.click(aaravBtn);

    expect(screen.getByDisplayValue('aarav@tylo.test')).toBeTruthy();
    expect(screen.getByDisplayValue('Business Head')).toBeTruthy();
  });

  it('toggles to Org hierarchy tab', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    const hierarchyTab = await screen.findByRole('tab', { name: /Org hierarchy/i });
    await user.click(hierarchyTab);

    expect(await screen.findByRole('heading', { name: 'Organizational hierarchy' })).toBeTruthy();
  });

  it('initiates Excel export on clicking Download Excel', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    const downloadBtn = await screen.findByRole('button', { name: /Download Excel/i });
    await user.click(downloadBtn);

    await waitFor(() => {
      expect(downloadExcel).toHaveBeenCalledWith('/users/export', 'Users_Master.xlsx');
    });
  });

  describe('changing an email', () => {
    const openAndType = async (value) => {
      const user = userEvent.setup();
      render(
        <MemoryRouter>
          <RolePermissionMasterPage />
        </MemoryRouter>,
      );
      await screen.findByText('Priya Sharma (you)');
      const box = await screen.findByDisplayValue('priya@tylo.test');
      await user.clear(box);
      await user.type(box, value);
      await user.click(screen.getByRole('button', { name: 'Update' }));
      return user;
    };
    const patches = () => api.mock.calls.filter(([, options]) => options?.method === 'PATCH');

    it('asks first, showing both addresses, and saves only after that', async () => {
      const user = await openAndType(' Priya.New@tylo.test');
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('priya@tylo.test')).toBeTruthy();
      expect(within(dialog).getByText('priya.new@tylo.test')).toBeTruthy();
      expect(patches()).toHaveLength(0);
      await user.click(within(dialog).getByRole('button', { name: 'Change Email' }));
      await waitFor(() => expect(patches()).toHaveLength(1));
      expect(patches()[0][1].body.email).toBe('priya.new@tylo.test');
    });

    it('saves nothing when cancelled', async () => {
      const user = await openAndType('new@tylo.test');
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(patches()).toHaveLength(0);
    });

    it('does not ask when only the capitals differ', async () => {
      await openAndType('PRIYA@tylo.test');
      await waitFor(() => expect(patches()).toHaveLength(1));
      expect(patches()[0][1].body).not.toHaveProperty('email');
    });
  });

  it('switches to create mode on clicking New person', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    const newBtn = await screen.findByRole('button', { name: 'New person' });
    await user.click(newBtn);

    expect(screen.getByRole('heading', { name: 'Create person' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add person' })).toBeTruthy();
  });

  it('renders redesigned Profile & Identity Header photo card with preview and App Header simulation', async () => {
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Profile & Identity' })).toBeTruthy();
    expect(screen.getByText('Header photo')).toBeTruthy();
    expect(screen.getByText(/Shown in the app header/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeTruthy();
    expect(screen.getByText('App Header Preview')).toBeTruthy();
  });
  it('shows unsaved changes in the save bar and on the tab, and Discard reverts them', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    await screen.findByText('Priya Sharma (you)');
    const update = screen.getByRole('button', { name: 'Update' });
    expect(update.disabled).toBe(true);
    expect(screen.getByText('No unsaved changes')).toBeTruthy();

    const name = screen.getByPlaceholderText('e.g. Priya Sharma');
    await user.clear(name);
    await user.type(name, 'Priya S');

    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    expect(update.disabled).toBe(false);
    expect(within(screen.getByRole('tab', { name: /Profile/ })).getByText('(unsaved changes)')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByDisplayValue('Priya Sharma')).toBeTruthy();
    expect(screen.getByText('No unsaved changes')).toBeTruthy();
  });

  it('asks before switching person when there are unsaved changes', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    await screen.findByText('Priya Sharma (you)');
    await user.type(screen.getByPlaceholderText('+91 9876543210'), '1');
    await user.click(screen.getByRole('button', { name: /Aarav Patel/i }));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(screen.queryByDisplayValue('aarav@tylo.test')).toBeNull();

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: /Aarav Patel/i }));
    expect(screen.getByDisplayValue('aarav@tylo.test')).toBeTruthy();
    confirmSpy.mockRestore();
  });

  it('opens the tab holding the problem when a new person cannot be saved', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <RolePermissionMasterPage />
      </MemoryRouter>,
    );

    await user.click(await screen.findByRole('button', { name: 'New person' }));
    await user.click(screen.getByRole('tab', { name: 'Security' }));
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(screen.getByText('Full name is required')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Profile/ }).getAttribute('aria-selected')).toBe('true');

    await user.type(screen.getByPlaceholderText('e.g. Priya Sharma'), 'New Person');
    await user.type(screen.getByPlaceholderText('name@tylo.com'), 'new@tylo.test');
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    expect(screen.getByText('Assign at least one access option in the Access tab')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Access/ }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('draftFingerprints', () => {
  const modules = [
    { id: 'documents', actions: { view: ['agreements:read'], add: ['agreements:write'] } },
    { id: 'masters', actions: { view: ['agreements:read'], add: ['agreements:write'] } },
  ];
  const base = { fullName: 'A', roleIds: [], moduleAccess: { documents: ['viewer', 'editor'], masters: ['viewer', 'editor'] } };

  it('flags an unticked box even when another module still grants the same permission key', () => {
    const edited = { ...base, moduleAccess: { ...base.moduleAccess, masters: ['viewer'] } };
    expect(draftFingerprints(edited, modules).access).not.toBe(draftFingerprints(base, modules).access);
  });

  it('treats tick order and an emptied module as no change', () => {
    const reordered = { ...base, moduleAccess: { masters: ['editor', 'viewer'], documents: ['editor', 'viewer'], other: [] } };
    expect(draftFingerprints(reordered, modules).access).toBe(draftFingerprints(base, modules).access);
  });
});
