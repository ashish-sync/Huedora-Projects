import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CampOpsLayout from './CampOpsLayout.jsx';

vi.mock('./useCampOpsAuth.js', () => ({
  useCampOpsAuth: () => ({
    hasPermission: () => true,
    canAccessCampModule: () => true,
    canRecoverCamps: () => true,
    isPaymentConfirmedAdmin: () => true,
    isStrictAdmin: () => true,
  }),
}));

vi.mock('./components/CampManageHeaderActions.jsx', () => ({
  CampManageHeaderActions: () => null,
}));

vi.mock('./components/CampWorkingStageSelect.jsx', () => ({
  CampWorkingStageSelect: () => null,
}));

vi.mock('./components/CampCreateModeSelect.jsx', () => ({
  CampCreateModeSelect: () => null,
}));

vi.mock('./components/CampRecoveryHeaderActions.jsx', () => ({
  CampRecoveryHeaderActions: () => null,
}));

function renderLayout(entry) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/camp-one" element={<CampOpsLayout />}>
          <Route path="manage" element={<div>Manage body</div>} />
          <Route path="recovery" element={<div>Recovery body</div>} />
          <Route path="communications" element={<div>Create body</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('CampOpsLayout return context', () => {
  afterEach(() => {
    cleanup();
  });

  it('does not show dashboard Back when Camp One was opened directly', async () => {
    renderLayout('/camp-one/manage');
    expect(await screen.findByText('Manage body')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '← Back' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Operations Dashboard' })).toBeNull();
  });

  it('keeps Operations Dashboard in crumbs without a Back control', async () => {
    const returnTo = '/dashboard?tab=drilldown&module=camps&from=2026-10-01&to=2026-10-31&preset=month';
    renderLayout(`/camp-one/manage?stage=execution&status=planned&returnTo=${encodeURIComponent(returnTo)}`);
    expect(await screen.findByText('Manage body')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '← Back' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Operations Dashboard' }).getAttribute('href')).toBe(returnTo);
  });

  it('exposes Deleted Camps as a third section switcher tab', async () => {
    renderLayout('/camp-one/manage');
    expect(await screen.findByText('Manage body')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Sab Theek?' })).toBeNull();
    const recovery = screen.getByRole('link', { name: 'Deleted Camps' });
    expect(recovery.getAttribute('href')).toBe('/camp-one/recovery');
    expect(screen.getByRole('link', { name: 'Create Camps' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Manage Camps' })).toBeTruthy();
    // Tabs name the section — no duplicate page H2 beside the switcher.
    expect(screen.queryByRole('heading', { level: 2, name: 'Manage Camps' })).toBeNull();
    // The page still has one h1 for screen readers.
    expect(screen.getByRole('heading', { level: 1, name: 'Camp One: Manage Camps' })).toBeTruthy();
  });

  it('activates Deleted Camps tab on the recovery route', async () => {
    renderLayout('/camp-one/recovery');
    expect(await screen.findByText('Recovery body')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Deleted Camps' }).className).toMatch(/is-active/);
    expect(screen.getByRole('link', { name: 'Manage Camps' }).className).not.toMatch(/is-active/);
  });
});
