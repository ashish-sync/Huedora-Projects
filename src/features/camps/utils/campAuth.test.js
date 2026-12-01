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
  const admin = { systemRole: 'Admin', designation: 'Ops. Manager' };
  const teamLeader = { systemRole: 'Admin', designation: 'Team Leader' };
  const user = { systemRole: 'User', designation: 'Camp Coordinator' };

  it('resolves system roles', () => {
    expect(resolveCampSystemRole(teamLeader)).toBe('Admin');
    expect(resolveCampSystemRole({ designation: 'Camp Coordinator' })).toBe('User');
    expect(isCampAdmin(admin)).toBe(true);
    expect(isCampAdmin(user)).toBe(false);
  });

  it('grants approve, confirm, and submit-to-finance to all three roles', () => {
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
