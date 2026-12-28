/**
 * Camp One centralised authorisation (client) — mirrors server campOps.auth.js.
 * What someone can do comes from the Camp One ticks in Access Control (View, Edit, Approve); Admin-only
 * extras also need System Role Admin. Visibility comes from Client Master + team scope (server).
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

function holds(user, ...keys) {
  if (isCampSuperAdmin(user)) return true;
  const held = Array.isArray(user?.permissions) ? user.permissions : [];
  return held.includes('*') || keys.some((key) => held.includes(key));
}

/** Any Camp One tick opens the module. */
export function canAccessCampModule(user = {}) {
  return holds(user, 'camps:read', 'camps:request', 'camps:approve');
}

/** Admin or Super Admin who also has Camp One. */
export function isCampAdminWithAccess(user = {}) {
  return isCampAdmin(user) && canAccessCampModule(user);
}

export function canReadCamps(user = {}) {
  return canAccessCampModule(user);
}

/** Edit: create and change camps. */
export function canRequestCamps(user = {}) {
  return holds(user, 'camps:request');
}

export function canApproveCamps(user = {}) {
  return holds(user, 'camps:approve');
}

export function canExportCamps(user = {}) {
  return canAccessCampModule(user);
}

export function canImportCamps(user = {}) {
  return canRequestCamps(user);
}

export function canConfirmPayment(user = {}) {
  return canApproveCamps(user);
}

/** Submit to Finance One, after Confirm Payment. */
export function canSubmitToFinance(user = {}) {
  return canApproveCamps(user);
}

export function canHoldPayment(user = {}) {
  return isCampAdmin(user) && canApproveCamps(user);
}

export function canUnholdPayment(user = {}) {
  return isCampAdmin(user) && canApproveCamps(user);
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

/** Compatibility map: the names the screens ask for → View, Edit or Approve. */
export function campPermissionGranted(user, permission) {
  if (!permission || !canAccessCampModule(user)) return false;
  const admin = isCampAdmin(user);
  const superAdmin = isCampSuperAdmin(user);
  const edit = canRequestCamps(user);
  const approve = canApproveCamps(user);

  const map = {
    'camps:read': true,
    'camps:request': edit,
    'camps:create': edit,
    'camps:update': edit,
    'camps:approve': approve,
    'camps:execute': approve,
    'camps:cancel': approve,
    'camps:review': approve,
    'camps:edit-pending': edit,
    'client-masters:read': true,
    'client-masters:create': edit,
    'client-masters:update': edit,
    'clients:read': true,
    'clients:create': edit,
    'clients:update': edit,
    'communications:read': edit,
    'communications:write': edit,
    'communications:manage': edit,
    'communications:configure': admin && approve,
    'import:execute': edit,
    'import:create': edit,
    'import:read': edit,
    'dashboard:read': true,
    // Confirm and Submit need Approve; Hold/Unhold use dedicated helpers.
    'finance:write': approve,
    'finance:read': true,
  };

  if (permission === 'users:write' || permission === 'users:create' || permission === 'users:update') {
    return admin;
  }
  if (permission === 'users:read') return admin || superAdmin;

  return map[permission] === true;
}
