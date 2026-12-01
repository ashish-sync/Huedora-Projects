/**
 * Camp One centralised authorisation (client) — mirrors server campOps.auth.js.
 * Authority from systemRole; visibility from Client Master + Team Leader scope (server).
 */

export const CAMP_SYSTEM_ROLES = Object.freeze(['Super Admin', 'Admin', 'User']);

export function normalizeSystemRoleKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeDesignationKey(designation) {
  return String(designation || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function resolveCampSystemRole(user = {}) {
  const explicit = normalizeSystemRoleKey(user?.systemRole);
  if (explicit === 'super admin') return 'Super Admin';
  if (explicit === 'admin') return 'Admin';
  if (explicit === 'user') return 'User';

  const designation = normalizeDesignationKey(user?.designation);
  const DESIGNATION_MAP = {
    'team leader': 'Admin',
    'team lead': 'Admin',
    'business head': 'Super Admin',
    'camp coordinator': 'User',
    'healthcare camp coordinator': 'User',
    'ops. manager': 'Admin',
    'ops. support team': 'User',
    'ops support team': 'User',
    manager: 'Admin',
    'operations leader': 'Admin',
    'system analyst': 'Admin',
    'lead - process & tech': 'Super Admin',
    'senior manager': 'Super Admin',
    'data analyst': 'User',
    'individual contributor': 'User',
    'logistics associate': 'User',
    'training manager': 'User',
  };
  return DESIGNATION_MAP[designation] || '';
}

export function isCampSuperAdmin(user = {}) {
  return resolveCampSystemRole(user) === 'Super Admin';
}

export function isCampAdmin(user = {}) {
  const role = resolveCampSystemRole(user);
  return role === 'Admin' || role === 'Super Admin';
}

export function canAccessCampModule(user = {}) {
  return CAMP_SYSTEM_ROLES.includes(resolveCampSystemRole(user));
}

export function canReadCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canRequestCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canApproveCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canExportCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canImportCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canConfirmPayment(user = {}) {
  return canAccessCampModule(user);
}

/** All three roles may Submit to Finance One after Confirm Payment. */
export function canSubmitToFinance(user = {}) {
  return canAccessCampModule(user);
}

export function canHoldPayment(user = {}) {
  return isCampAdmin(user);
}

export function canUnholdPayment(user = {}) {
  return isCampAdmin(user);
}

export function canOverrideCancelled(user = {}) {
  return isCampAdmin(user);
}

export function canEditPaymentConfirmed(user = {}) {
  return isCampAdmin(user);
}

export function canDeleteCamps(user = {}) {
  return isCampSuperAdmin(user);
}

export function canRecoverCamps(user = {}) {
  return isCampSuperAdmin(user);
}

export function isTeamLeaderDesignation(designation) {
  return normalizeDesignationKey(designation) === 'team leader';
}

export function canSetHistoricalCampDates(user = {}) {
  if (!user) return false;
  if (isCampAdmin(user)) return true;
  return isTeamLeaderDesignation(user.designation);
}

export function canEditCampRecord(user = {}, camp = {}) {
  if (!canRequestCamps(user)) return false;
  const status = String(camp?.status || '').trim().toLowerCase();
  if (status === 'cancelled' && !canOverrideCancelled(user)) return false;
  const submit = String(camp?.paymentSubmitStatus || '').trim().toLowerCase();
  if (submit === 'payment_confirmed' && !canEditPaymentConfirmed(user)) return false;
  return true;
}

/** Compatibility map: legacy permission strings → system-role capability. */
export function campPermissionGranted(user, permission) {
  if (!permission || !canAccessCampModule(user)) return false;
  const admin = isCampAdmin(user);
  const superAdmin = isCampSuperAdmin(user);

  const map = {
    'camps:read': true,
    'camps:request': true,
    'camps:create': true,
    'camps:update': true,
    'camps:approve': true,
    'camps:execute': true,
    'camps:cancel': true,
    'camps:review': true,
    'camps:edit-pending': true,
    'client-masters:read': true,
    'client-masters:create': true,
    'client-masters:update': true,
    'clients:read': true,
    'clients:create': true,
    'clients:update': true,
    'communications:read': true,
    'communications:write': true,
    'communications:manage': true,
    'communications:configure': admin,
    'import:execute': true,
    'import:create': true,
    'import:read': true,
    'dashboard:read': true,
    // Confirm is open to all three roles; Hold/Unhold use dedicated helpers.
    'finance:write': true,
    'finance:read': true,
  };

  if (permission === 'users:write' || permission === 'users:create' || permission === 'users:update') {
    return admin;
  }
  if (permission === 'users:read') return admin || superAdmin;

  return map[permission] === true;
}
