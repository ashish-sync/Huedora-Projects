import { useCallback, useMemo } from 'react';
import { useAuth as useTyloAuth } from '../../shared/auth.jsx';
import { getErrorMessage } from '../../shared/importErrors.js';
import {
  canAccessCampModule,
  canApproveCamps as canApproveCampsForUser,
  canConfirmPayment as canConfirmPaymentForUser,
  canDeleteCamps,
  canEditCampRecord as canEditCampRecordForUser,
  canHoldPayment as canHoldPaymentForUser,
  canRecoverCamps,
  canSetHistoricalCampDates as canSetHistoricalCampDatesForUser,
  canSubmitToFinance as canSubmitToFinanceForUser,
  canUnholdPayment as canUnholdPaymentForUser,
  campPermissionGranted,
  isCampAdmin,
  isCampSuperAdmin,
  isTeamLeaderDesignation,
  resolveCampSystemRole,
} from './utils/campAuth.js';

/**
 * Camp One auth — three System Roles only (no camps:* / finance:* bypass).
 * hasPermission remains as a compatibility shim for existing UI call sites.
 */
export function useCampOpsAuth() {
  const { user, can, isSuperAdmin: isPlatformSuperAdmin, canDelete } = useTyloAuth();

  const primaryRoleLabel = useMemo(() => {
    const systemRole = resolveCampSystemRole(user);
    if (systemRole) return systemRole;
    const raw = (user?.roles || []).map((r) => r?.name).filter(Boolean);
    if (raw.length) return raw.join(', ');
    if (user?.role) return String(user.role);
    return 'member';
  }, [user]);

  const moduleAccess = canAccessCampModule(user);
  const admin = isCampAdmin(user);
  const superAdmin = isCampSuperAdmin(user) || Boolean(isPlatformSuperAdmin?.());

  const hasPermission = useCallback((permission) => {
    if (!permission) return false;
    // Camp One: system role only — ignore legacy RBAC camps:* grants.
    if (campPermissionGranted(user, permission)) return true;
    // Non-camp modules still use platform can() (e.g. users:write elsewhere).
    if (permission.startsWith('camps:')
      || permission.startsWith('client-masters:')
      || permission.startsWith('clients:')
      || permission.startsWith('communications:')
      || permission.startsWith('import:')
      || permission === 'dashboard:read'
      || permission.startsWith('finance:')) {
      return false;
    }
    return can(permission) || can('*');
  }, [can, user]);

  const canApproveCamps = useCallback(
    () => canApproveCampsForUser(user),
    [user],
  );
  const canRejectCamps = useCallback(
    () => canApproveCampsForUser(user),
    [user],
  );
  const canEditCampRecord = useCallback(
    (camp) => canEditCampRecordForUser(user, camp),
    [user],
  );
  const canSetHistoricalCampDates = useCallback(
    () => canSetHistoricalCampDatesForUser(user),
    [user],
  );
  const canConfirmPayment = useCallback(
    () => canConfirmPaymentForUser(user),
    [user],
  );
  const canSubmitToFinance = useCallback(
    () => canSubmitToFinanceForUser(user),
    [user],
  );
  const canHoldPayment = useCallback(
    () => canHoldPaymentForUser(user),
    [user],
  );
  const canUnholdPayment = useCallback(
    () => canUnholdPaymentForUser(user),
    [user],
  );

  return {
    user: user
      ? {
          ...user,
          role: primaryRoleLabel,
          name: user.fullName || user.name,
          systemRole: resolveCampSystemRole(user) || user.systemRole,
        }
      : user,
    can,
    hasPermission,
    canAccessCampModule: () => moduleAccess,
    isAdminUser: () => admin,
    isStrictAdmin: () => admin,
    /** Platform System Role Super Admin only (record delete / recovery). */
    isSuperAdmin: () => superAdmin,
    /** System Role Admin | Super Admin — Payment Confirmed / Hold / stage override. */
    isPaymentConfirmedAdmin: () => admin,
    canDeleteRecords: () => canDeleteCamps(user) || Boolean(canDelete?.()),
    /** Covers every client, so Team Leaders are left out (the server checks too). */
    canSeeDoctorConsents: () => admin && !isTeamLeaderDesignation(user?.designation),
    /** What clients answered: Admin and Super Admin only (the server checks too). */
    canSeeClientFeedback: () => admin,
    canRecoverCamps: () => canRecoverCamps(user) || superAdmin,
    canApproveCamps,
    canRejectCamps,
    canEditCampRecord,
    canSetHistoricalCampDates,
    canConfirmPayment,
    canSubmitToFinance,
    canHoldPayment,
    canUnholdPayment,
    primaryRoleLabel,
  };
}

export function apiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return getErrorMessage(err?.details?.message || err, fallback);
}

/** Alias for ported HueDora pages that import `useAuth`. */
export { useCampOpsAuth as useAuth };
