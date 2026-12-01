/**
 * Client mirror of Request One approval matrix (designation / role name).
 * Must stay identical to Server `modules/assetRequests/requestApproval.js`
 * for required keys, aliases, and type→approver mapping.
 * Repair & Service: either Ops. Manager OR Ops. Support Team — one approval.
 * (Org rename: Operations Leader → Ops. Manager / Manager;
 *  Training Manager → Ops. Support Team.)
 * Admin (role, designation, or `*` permission) may approve every request type.
 *
 * Note: Request One approve/reject API uses Option A (Reporting Manager /
 * Director / Business Head / Admin) via shared/approvalAuthority.js.
 * This matrix drives notify targeting parity and legacy type helpers.
 */

/** Canonical keys used in matching (lowercase, collapsed spaces). */
export const APPROVER_KEYS = Object.freeze({
  OPERATIONS_LEADER: 'ops. manager',
  TRAINING_MANAGER: 'ops. support team',
  ADMIN: 'admin',
});

/**
 * Accept current titles plus pre-rename synonyms so transitional rows still match.
 * Ops. Manager covers former Manager / Operations Leader;
 * Ops. Support Team covers former Training Manager / Ops Support Team.
 */
const OPERATIONS_LEADER_ALIASES = new Set([
  'ops. manager',
  'manager',
  'operations leader',
  'operations head',
  'operations manager',
]);

const TRAINING_MANAGER_ALIASES = new Set([
  'ops. support team',
  'ops support team',
  'training manager',
  'training head',
]);

const ADMIN_ALIASES = new Set([
  'admin',
  'administrator',
  'super admin',
  'superadmin',
]);

export function normalizeApproverKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function isOperationsLeaderKey(key) {
  return OPERATIONS_LEADER_ALIASES.has(normalizeApproverKey(key));
}

export function isTrainingManagerKey(key) {
  return TRAINING_MANAGER_ALIASES.has(normalizeApproverKey(key));
}

export function isAdminKey(key) {
  return ADMIN_ALIASES.has(normalizeApproverKey(key));
}

/**
 * Required approver keys for a request type.
 * Empty array → fall back to permission-based approve (legacy types).
 */
export function requiredApproverKeysForType(requestType) {
  const t = String(requestType || '').trim().toUpperCase();
  switch (t) {
    case 'REPAIR':
    case 'MAINTENANCE':
      return [APPROVER_KEYS.OPERATIONS_LEADER, APPROVER_KEYS.TRAINING_MANAGER];
    case 'LOGISTICS':
    case 'MOVEMENT':
      return [APPROVER_KEYS.OPERATIONS_LEADER];
    case 'TRAINING':
      return [APPROVER_KEYS.TRAINING_MANAGER];
    case 'HIRING':
      return [APPROVER_KEYS.OPERATIONS_LEADER];
    default:
      return [];
  }
}

export function approvalRuleLabel(requestType) {
  const t = String(requestType || '').trim().toUpperCase();
  switch (t) {
    case 'REPAIR':
    case 'MAINTENANCE':
      return 'Ops. Manager, Ops. Support Team, or Admin';
    case 'LOGISTICS':
    case 'MOVEMENT':
    case 'HIRING':
      return 'Ops. Manager or Admin';
    case 'TRAINING':
      return 'Ops. Support Team or Admin';
    default:
      return 'an authorized approver or Admin';
  }
}

function userApproverKeys(user) {
  const keys = new Set();
  const designation = normalizeApproverKey(user?.designation);
  if (designation) keys.add(designation);
  for (const role of user?.roles || user?.roleIds || []) {
    const name = normalizeApproverKey(role?.name || role);
    if (name) keys.add(name);
  }
  return keys;
}

export function userMatchesApproverKeys(user, requiredKeys) {
  if (!requiredKeys?.length) return true;
  const have = userApproverKeys(user);
  for (const key of requiredKeys) {
    const k = normalizeApproverKey(key);
    if (k === APPROVER_KEYS.OPERATIONS_LEADER) {
      for (const h of have) {
        if (isOperationsLeaderKey(h)) return true;
      }
    } else if (k === APPROVER_KEYS.TRAINING_MANAGER) {
      for (const h of have) {
        if (isTrainingManagerKey(h)) return true;
      }
    } else if (have.has(k)) {
      return true;
    }
  }
  return false;
}

export function isAdminApprover(user, can) {
  if (typeof can === 'function' && can('*')) return true;
  if (Array.isArray(user?.permissions) && user.permissions.includes('*')) return true;
  const have = userApproverKeys(user);
  for (const h of have) {
    if (isAdminKey(h)) return true;
  }
  return false;
}

/**
 * @param {object} user - auth user
 * @param {(perm: string) => boolean} can - auth can()
 * @param {string} requestType
 */
export function canApproveRequestType(user, can, requestType) {
  if (isAdminApprover(user, can)) return true;
  const required = requiredApproverKeysForType(requestType);
  if (required.length) {
    return userMatchesApproverKeys(user, required);
  }
  return (
    (typeof can === 'function' && (can('asset-requests:approve') || can('movements:approve'))) ||
    false
  );
}
