/**
 * Who may raise what in Request One. Mirrors RAISE_REQUEST_PERMISSIONS and
 * assertCreatePermission on the server; keep the two in step.
 */
const EVERYTHING = 'asset-requests:request';

const TYPE_PERMISSIONS = {
  SERVICE: ['assets:request', 'repairs:write', 'maintenance:write'],
  LOGISTICS: ['logistics:request'],
  REIMBURSEMENT: ['finance:request'],
  MASTER_ADD: ['masters:products:request', 'masters:people:request'],
  OTHER: ['assets:request', 'agreements:request'],
  TRAINING: [],
  HIRING: [],
};

const TOPIC_PERMISSIONS = {
  'Asset Request': 'assets:request',
  'Document Request': 'agreements:request',
};

export const RAISE_REQUEST_PERMISSIONS = [
  EVERYTHING,
  ...new Set(Object.values(TYPE_PERMISSIONS).flat()),
];

const canAny = (can, keys) => can('*') || can(EVERYTHING) || keys.some((key) => can(key));

export const canRaiseAnyRequest = (can) => canAny(can, RAISE_REQUEST_PERMISSIONS);
export const canRaiseType = (can, type) => canAny(can, TYPE_PERMISSIONS[type] || []);
export const canRaiseTopic = (can, topic) => canAny(can, [TOPIC_PERMISSIONS[topic]].filter(Boolean));
/** Products and Finance records are one Master One level; Document One and Camp One records the other. */
export const canRequestMaster = (can, moduleId) =>
  canAny(can, [
    ['inventory', 'movement'].includes(moduleId) ? 'masters:products:request' : 'masters:people:request',
  ]);
