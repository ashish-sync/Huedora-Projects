import { describe, expect, it } from 'vitest';
import {
  canAccessCampModule,
  canApproveCamps,
  canConfirmPayment,
  canSubmitToFinance,
  canDeleteCamps,
  canEditCampRecord,
  canHoldPayment,
  canRecoverCamps,
  canUnholdPayment,
  campPermissionGranted,
  isCampAdmin,
  resolveCampSystemRole,
} from './campAuth.js';

describe('campAuth', () => {
  const superAdmin = { systemRole: 'Super Admin' };
  const permissions = ['camps:read', 'camps:request', 'camps:approve'];
  const admin = { systemRole: 'Admin', designation: 'Ops. Manager', permissions };
  const teamLeader = { systemRole: 'Admin', designation: 'Team Leader', permissions };
  const user = { systemRole: 'User', designation: 'Camp Coordinator', permissions };

  it('follows the Camp One ticks, whatever the System Role', () => {
    for (const systemRole of ['User', 'Admin']) {
      const none = { systemRole, permissions: [] };
      const view = { systemRole, permissions: ['camps:read'] };
      const edit = { systemRole, permissions: ['camps:read', 'camps:request'] };
      const approve = { systemRole, permissions: ['camps:read', 'camps:approve'] };
      expect(canAccessCampModule(none)).toBe(false);
      expect([canAccessCampModule(view), canEditCampRecord(view, {}), canApproveCamps(view)]).toEqual([true, false, false]);
      expect(campPermissionGranted(view, 'camps:create')).toBe(false);
      expect([canEditCampRecord(edit, {}), canApproveCamps(edit), canSubmitToFinance(edit)]).toEqual([true, false, false]);
      expect([canEditCampRecord(approve, {}), canApproveCamps(approve), canConfirmPayment(approve)]).toEqual([false, true, true]);
      expect(canHoldPayment(edit)).toBe(false);
    }
  });

  it('resolves system roles', () => {
    expect(resolveCampSystemRole(teamLeader)).toBe('Admin');
    expect(resolveCampSystemRole({ designation: 'Camp Coordinator' })).toBe('User');
    expect(isCampAdmin(admin)).toBe(true);
    expect(isCampAdmin(user)).toBe(false);
  });

  it('grants approve, confirm, and submit-to-finance with all three ticks', () => {
    for (const actor of [superAdmin, admin, user]) {
      expect(canAccessCampModule(actor)).toBe(true);
      expect(canApproveCamps(actor)).toBe(true);
      expect(canConfirmPayment(actor)).toBe(true);
      expect(canSubmitToFinance(actor)).toBe(true);
      expect(campPermissionGranted(actor, 'camps:read')).toBe(true);
    }
  });

  it('restricts Hold/Unhold/delete/recovery', () => {
    expect(canHoldPayment(user)).toBe(false);
    expect(canUnholdPayment(user)).toBe(false);
    expect(canHoldPayment(admin)).toBe(true);
    expect(canDeleteCamps(admin)).toBe(false);
    expect(canRecoverCamps(admin)).toBe(false);
    expect(canDeleteCamps(superAdmin)).toBe(true);
    expect(canRecoverCamps(superAdmin)).toBe(true);
  });

  it('locks Cancelled for Users', () => {
    expect(canEditCampRecord(user, { status: 'cancelled' })).toBe(false);
    expect(canEditCampRecord(admin, { status: 'cancelled' })).toBe(true);
    expect(canEditCampRecord(user, { status: 'rejected' })).toBe(true);
  });
});
