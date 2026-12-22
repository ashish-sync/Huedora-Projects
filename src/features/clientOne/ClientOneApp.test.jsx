import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ClientOneApp from './ClientOneApp.jsx';
import { clearClientOneSession, setClientOneSession } from './clientOneSession.js';

const login = vi.fn();
const dashboard = vi.fn();
const camps = vi.fn();
const camp = vi.fn();
const logout = vi.fn();
const hcw = vi.fn();
const calendar = vi.fn();
const invoices = vi.fn();
const annexures = vi.fn();
const mis = vi.fn();
const campRequestLink = vi.fn();
const purchaseOrders = vi.fn();
const clinicInsightsToday = vi.fn();

vi.mock('./clientOneApi.js', () => ({
  setClientOneApiMode: vi.fn(),
  getClientOneApiMode: () => 'external',
  clientOneApi: {
    login: (...args) => login(...args),
    dashboard: (...args) => dashboard(...args),
    camps: (...args) => camps(...args),
    loadAllCamps: async (...args) => {
      const batch = await camps(...args);
      return batch?.data || [];
    },
    camp: (...args) => camp(...args),
    logout: (...args) => logout(...args),
    hcw: (...args) => hcw(...args),
    calendar: (...args) => calendar(...args),
    invoices: (...args) => invoices(...args),
    annexures: (...args) => annexures(...args),
    mis: (...args) => mis(...args),
    campRequestLink: (...args) => campRequestLink(...args),
    purchaseOrders: (...args) => purchaseOrders(...args),
    clinicInsightsToday: (...args) => clinicInsightsToday(...args),
    listMembers: vi.fn(async () => ({ tree: [], members: [], capabilities: { canManage: true, role: 'programme', maxCreateLevel: 'ho' } })),
    createMember: vi.fn(),
    updateMember: vi.fn(),
    rotateMemberPin: vi.fn(),
  },
}));

describe('ClientOneApp', () => {
  beforeEach(() => {
    clearClientOneSession();
    login.mockReset();
    dashboard.mockReset();
    camps.mockReset();
    camp.mockReset();
    logout.mockReset();
    campRequestLink.mockReset();
    purchaseOrders.mockReset();
    campRequestLink.mockResolvedValue({ url: 'http://localhost/c/TESTLINK' });
    purchaseOrders.mockResolvedValue([]);
    camps.mockResolvedValue({ data: [] });
  });

  afterEach(() => {
    cleanup();
    clearClientOneSession();
  });

  it(
    'gates the portal behind a PIN and then shows dashboard KPIs',
    async () => {
      const user = userEvent.setup();
      login.mockResolvedValue({
        token: 'tok',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        client: { name: 'Acme', programName: 'Oncology', campName: 'BMD', accessId: 'ABC123' },
        features: {
          dashboard: true,
          campTracker: true,
          hcw: true,
          calendar: true,
          invoices: true,
          annexures: true,
          mis: true,
          campRequestLink: true,
          poUpload: true,
        },
      });
      dashboard.mockResolvedValue({
        client: { name: 'Acme', programName: 'Oncology', campName: 'BMD' },
        kpis: {
          total: 3,
          campCount: 3,
          patientsScreened: 120,
          uniqueDoctors: 4,
          approved: 1,
          executed: 1,
          cancelled: 0,
          pending: 1,
          upcoming7Days: 1,
          executionCompletionPct: 50,
          chargeable: 1,
        },
        charts: {},
        leaderboards: { doctors: [], mrs: [] },
      });

      render(
        <MemoryRouter initialEntries={['/client-one']}>
          <Routes>
            <Route path="/client-one" element={<ClientOneApp />} />
            <Route path="/o/:accessId" element={<ClientOneApp />} />
          </Routes>
        </MemoryRouter>,
      );

      expect(screen.getByRole('heading', { name: 'Client One' })).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
      expect(screen.queryByRole('img', { name: /TYLO One/i })).toBeNull();
      expect(screen.queryByText('Client portal')).toBeNull();
      expect(screen.queryByText(/^C1$/)).toBeNull();
      expect(screen.getByText(/Program operations,/i)).toBeTruthy();
      expect(screen.getByText(/securely in one place\./i)).toBeTruthy();
      expect(screen.getByText(/SPOC mobile or email/i)).toBeTruthy();
      expect(screen.getByLabelText(/Engineered by HueDora & Co\./i)).toBeTruthy();
      await user.type(screen.getByLabelText(/Mobile or email/i), '9876543210');
      await user.type(screen.getByLabelText(/^PIN/i), '123456');
      await user.click(screen.getByRole('button', { name: 'Continue' }));

      await waitFor(
        () => {
          expect(login).toHaveBeenCalledWith({
            identifier: '9876543210',
            pin: '123456',
            password: '',
            accessId: '',
          });
          expect(screen.getByRole('button', { name: 'Overview' })).toBeTruthy();
          expect(screen.getByRole('button', { name: 'Camps & Booking' })).toBeTruthy();
          expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeTruthy();
          expect(screen.queryByText('OPERATIONS')).toBeNull();
          expect(screen.queryByText(/Health Camp Operations/i)).toBeNull();
          expect(screen.getByText('Total Camps')).toBeTruthy();
          expect(screen.getByText('Patients Screened')).toBeTruthy();
          expect(screen.getByText('Unique Doctors')).toBeTruthy();
          expect(screen.getByText('3')).toBeTruthy();
          expect(screen.getAllByText(/Acme/).length).toBeGreaterThan(0);
          expect(document.querySelector('.client-one--sidebar-collapsed')).toBeTruthy();
        },
        { timeout: 10_000 },
      );
    },
    15_000,
  );

  it('opens Power BI drill-down table when clicking a KPI card and returns on back click', async () => {
    const user = userEvent.setup();
    login.mockResolvedValue({
      token: 'tok-drilldown',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      client: { name: 'Acme Health', programName: 'BMD', campName: 'Camp A', accessId: 'DRILL1' },
      features: { dashboard: true, campTracker: true },
    });
    dashboard.mockResolvedValue({
      client: { name: 'Acme Health', programName: 'BMD', campName: 'Camp A' },
      kpis: {
        total: 1,
        campCount: 1,
        patientsScreened: 25,
        uniqueDoctors: 1,
        executed: 1,
        planned: 0,
        cancelled: 0,
      },
      charts: {},
      leaderboards: { doctors: [], mrs: [] },
    });
    camps.mockResolvedValue({
      data: [
        {
          _id: 'camp-101',
          campId: 'CMP-101',
          campDate: '2026-11-05',
          status: 'executed',
          executionStatus: 'executed',
          doctorName: 'Dr. Drilldown',
          city: 'Mumbai',
          state: 'Maharashtra',
          actualPatients: 25,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/client-one']}>
        <Routes>
          <Route path="/client-one" element={<ClientOneApp />} />
        </Routes>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText(/Mobile or email/i), 'name@acme.com');
    await user.click(screen.getByRole('tab', { name: 'Password' }));
    await user.type(screen.getByPlaceholderText(/At least 8 characters/i), 'secretpass');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        identifier: 'name@acme.com',
        pin: '',
        password: 'secretpass',
        accessId: '',
      });
      expect(screen.getByText('Total Camps')).toBeTruthy();
    });

    // Click the Total Camps KPI card to drill down
    await user.click(screen.getByText('Total Camps'));

    await waitFor(() => {
      expect(screen.getByLabelText('Back to dashboard')).toBeTruthy();
      expect(screen.getByText('CMP-101')).toBeTruthy();
      expect(screen.getByText('Dr. Drilldown')).toBeTruthy();
    });

    // Click Back to Dashboard
    await user.click(screen.getByLabelText('Back to dashboard'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeTruthy();
      expect(screen.queryByText('OPERATIONS')).toBeNull();
      expect(screen.queryByText(/Health Camp Operations/i)).toBeNull();
    });
  });

  it('starts preview mode in full portal view with collapsed sidebar and one exit action', async () => {
    const user = userEvent.setup();
    const onExitPreview = vi.fn();
    setClientOneSession({
      token: 'preview-token',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      client: { name: 'Apex Diagnostics', programName: 'Apex Dialysis', campName: 'BMD', accessId: 'PRE123' },
      features: { dashboard: true, campTracker: true, hcw: true },
      mode: 'preview',
    }, 'preview');
    dashboard.mockResolvedValue({
      client: { name: 'Apex Diagnostics', programName: 'Apex Dialysis', campName: 'BMD' },
      kpis: {
        total: 0,
        campCount: 0,
        patientsScreened: 0,
        uniqueDoctors: 0,
        executed: 0,
        planned: 0,
        cancelled: 0,
      },
      charts: {},
      leaderboards: { doctors: [], mrs: [] },
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/client-one/preview/cm-1']}>
        <Routes>
          <Route
            path="/client-one/preview/:clientMasterId"
            element={<ClientOneApp mode="preview" onExitPreview={onExitPreview} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Operations Overview' })).toBeTruthy();
    });

    expect(container.querySelector('.client-one--sidebar-collapsed')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Exit preview' })).toHaveLength(1);
    expect(screen.queryByText(/Internal preview/i)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Exit preview' }));
    expect(onExitPreview).toHaveBeenCalledTimes(1);
  });

  describe('Clinic Insights', () => {
    const openPortal = async (features) => {
      const client = { name: 'Apex Diagnostics', programName: 'Apex Dialysis', campName: 'BMD' };
      setClientOneSession({
        token: 'tok',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        client,
        features,
        mode: 'preview',
      }, 'preview');
      dashboard.mockResolvedValue({ client, features, kpis: {}, charts: {}, leaderboards: { doctors: [], mrs: [] } });
      clinicInsightsToday.mockReset();
      clinicInsightsToday.mockResolvedValue({ date: '2026-12-23', summary: {}, rows: [] });
      render(<MemoryRouter><ClientOneApp mode="preview" /></MemoryRouter>);
      await screen.findByRole('heading', { name: 'Operations Overview' });
    };

    it('opens from the header button, stays open, and leaves through the sidebar', async () => {
      const user = userEvent.setup();
      await openPortal({ dashboard: true, clinicInsights: true });

      await user.click(screen.getByRole('button', { name: 'Clinic Insights' }));
      expect(await screen.findByText(/No clinics in today/)).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Clinic Insights' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Operations Overview' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Overview' }));
      expect(await screen.findByRole('heading', { name: 'Operations Overview' })).toBeTruthy();
    });

    it('has no button when the client does not have the feature', async () => {
      await openPortal({ dashboard: true, clinicInsights: false });
      expect(screen.queryByRole('button', { name: 'Clinic Insights' })).toBeNull();
      expect(clinicInsightsToday).not.toHaveBeenCalled();
    });
  });
});
