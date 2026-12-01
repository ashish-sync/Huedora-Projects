/**
 * Who may return a camp from Finance One Payout Queue → Camp One Financial.
 * Keep in sync with Server campPayoutReturn.js (CAMP-010).
 * Capability: Admin / finance:payout-return / Accounts role / Ops designations.
 * No person-specific email or name allowlists.
 */

const RETURN_ROLES = new Set(['admin', 'accounts']);
const RETURN_SYSTEM_ROLES = new Set(['admin', 'super admin']);
const RETURN_DESIGNATIONS = new Set([
  'ops. support team',
  'ops. manager',
  'ops support team',
  'manager',
  // Pre-rename titles (transitional)
  'accounts',
  'lead - technology & process implementation',
  'lead - process & tech',
]);

function normalizeKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ');
}

export function canReturnCampFromPayoutQueue(user) {
  if (!user) return false;
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  if (perms.includes('*') || perms.includes('finance:payout-return')) return true;

  const systemRole = normalizeKey(user.systemRole);
  if (RETURN_SYSTEM_ROLES.has(systemRole)) return true;

  const designation = normalizeKey(user.designation);
  if (RETURN_DESIGNATIONS.has(designation)) return true;

  for (const role of user.roles || []) {
    const name = normalizeKey(role?.name || role);
    if (RETURN_ROLES.has(name)) return true;
  }

  return false;
}
