import { CHARGEABLE_STATUSES } from './campLifecycle';

export { CHARGEABLE_STATUSES };

export const CAMP_CLOSURE_TYPES = [
  'Cancelled by Client',
  'Refused',
  'Cancelled by Tylo',
];

export const CAMP_CLOSURE_TAXONOMY = {
  'Cancelled by Client': {
    'Client Decision': [
      { value: 'client_cancelled', label: 'Client Cancelled' },
      { value: 'client_rescheduled', label: 'Client Rescheduled' },
    ],
  },
  Refused: {
    'Request Issue': [
      { value: 'other_request_issues', label: 'Other Request Issues' },
      { value: 'duplicate_request', label: 'Duplicate Request' },
      { value: 'delayed_confirmation', label: 'Delayed Confirmation' },
      { value: 'short_notice', label: 'Short Notice' },
      { value: 'non_serviceable_hq', label: 'Non Serviceable HQ' },
    ],
  },
  'Cancelled by Tylo': {
    'Resource Issue': [
      { value: 'hcw_unavailability', label: 'HCW Unavailability' },
      { value: 'hcw_backout', label: 'HCW Backout' },
    ],
    'Operational Issue': [
      { value: 'punctuality', label: 'Punctuality' },
      { value: 'compliance_knowledge', label: 'Compliance & Knowledge' },
      { value: 'grooming_issue', label: 'Grooming Issue' },
    ],
    'Device & Inventory': [
      { value: 'device_failure', label: 'Device Failure' },
      { value: 'inventory_shortage', label: 'Inventory Shortage' },
      { value: 'missing_consumables', label: 'Missing Consumables' },
    ],
    'External Factors': [
      { value: 'adverse_weather', label: 'Adverse Weather' },
      { value: 'force_majeure', label: 'Force Majeure' },
    ],
    Other: [
      { value: 'other_mandatory_remarks', label: 'Other (Mandatory Remarks)' },
    ],
  },
};

/**
 * Cancel camp → Cancelled by Tylo → Reason dropdown values.
 * Client One "Tylo Cancellation Reasons" chart uses this exact list.
 */
export const CANCELLED_BY_TYLO_REASON_LABELS = Object.keys(
  CAMP_CLOSURE_TAXONOMY['Cancelled by Tylo'],
);

export const CAMP_CLOSURE_DESCRIPTIONS = {
  'Cancelled by Client': 'The Client requested cancellation.',
  Refused: 'Camp request is refused and will not proceed.',
  'Cancelled by Tylo': 'KHW / Tylo cancelled this camp.',
};

const LEGACY_CLOSURE_ALIASES = {
  'Cancelled by TCPL': 'Cancelled by Tylo',
};

export function normalizeClosureType(value = '') {
  const raw = String(value || '').trim();
  return LEGACY_CLOSURE_ALIASES[raw] || raw;
}

export function isCampHcwAssigned(camp = {}) {
  if (camp.assignmentStatus === 'Assigned') return true;
  if (camp.hcwContactId) return true;
  if (camp.assignmentDecision === 'assign' && (camp.hcwName || camp.hcwContact)) return true;
  if (camp.lifecycleStage === 'execution' && camp.assignmentDecision === 'assign') return true;
  return false;
}

export function resolveClosureStage(camp = {}, explicitStage = '') {
  return String(explicitStage || camp.lifecycleStage || 'request').trim();
}

/** Stage → allowed closure types — keep identical to Server CLOSURE_TYPES_BY_STAGE (CAMP-005). */
export const CLOSURE_TYPES_BY_STAGE = Object.freeze({
  request: ['Refused'],
  assignment: ['Refused'],
  execution: ['Cancelled by Tylo', 'Cancelled by Client'],
  financial: [],
});

export function getAvailableClosureTypes(camp = {}, stage = '') {
  const resolvedStage = resolveClosureStage(camp, stage);
  return [...(CLOSURE_TYPES_BY_STAGE[resolvedStage] || CLOSURE_TYPES_BY_STAGE.request)];
}

export function getClosureReasonCategories(closureType, camp = {}, stage = '') {
  const normalizedType = normalizeClosureType(closureType);
  const allowedTypes = getAvailableClosureTypes(camp, stage);
  if (!allowedTypes.includes(normalizedType)) return [];
  const tree = CAMP_CLOSURE_TAXONOMY[normalizedType];
  return tree ? Object.keys(tree) : [];
}

export function hasSingleClosureReasonCategory(closureType, camp = {}, stage = '') {
  return getClosureReasonCategories(closureType, camp, stage).length === 1;
}

export function resolveClosureReasonCategory(closureType, reasonCategory = '', camp = {}, stage = '') {
  const categories = getClosureReasonCategories(closureType, camp, stage);
  const selected = String(reasonCategory || '').trim();
  if (selected && categories.includes(selected)) return selected;
  if (categories.length === 1) return categories[0];
  return '';
}

export function getClosureSubReasons(closureType, reasonCategory) {
  const tree = CAMP_CLOSURE_TAXONOMY[normalizeClosureType(closureType)];
  if (!tree || !reasonCategory) return [];
  return tree[reasonCategory] || [];
}

export function findClosureSubReason(closureType, reasonCategory, subReasonValue) {
  return getClosureSubReasons(closureType, reasonCategory)
    .find((item) => item.value === subReasonValue) || null;
}

export function closureSubReasonRequiresRemarks(subReasonValue) {
  return subReasonValue === 'other_mandatory_remarks'
    || subReasonValue === 'other_request_issues';
}

export function closureRequiresChargeableStatus(camp = {}, stage = '') {
  return resolveClosureStage(camp, stage) === 'execution';
}

export function buildClosureDetails(camp = {}, stage = '') {
  const availableTypes = getAvailableClosureTypes(camp, stage);
  const closureType = availableTypes.length === 1 ? availableTypes[0] : '';
  const existingChargeable = String(camp.chargeableStatus || '').trim();
  return {
    closureType,
    reasonCategory: closureType
      ? resolveClosureReasonCategory(closureType, '', camp, stage)
      : '',
    subReason: '',
    remarks: '',
    chargeableStatus: CHARGEABLE_STATUSES.includes(existingChargeable)
      ? existingChargeable
      : '',
  };
}

export function isClosureDetailsReady(details = {}, camp = {}, stage = '') {
  const closureType = normalizeClosureType(details.closureType);
  const reasonCategory = resolveClosureReasonCategory(
    closureType,
    details.reasonCategory,
    camp,
    stage,
  );
  const subReason = String(details.subReason || '').trim();
  if (!getAvailableClosureTypes(camp, stage).includes(closureType)) return false;
  if (!reasonCategory) return false;
  if (!findClosureSubReason(closureType, reasonCategory, subReason)) return false;
  if (closureSubReasonRequiresRemarks(subReason) && !String(details.remarks || '').trim()) {
    return false;
  }
  if (closureRequiresChargeableStatus(camp, stage)) {
    const chargeableStatus = String(details.chargeableStatus || '').trim();
    if (!CHARGEABLE_STATUSES.includes(chargeableStatus)) return false;
  }
  return true;
}

/**
 * Build API payload from the already-validated modal form.
 * Prefer the user-selected Reason when it exists in the taxonomy — do not re-gate
 * through getAvailableClosureTypes without camp/stage (that defaults to request and
 * incorrectly clears "Other" for Cancelled by Tylo → server "Select a reason").
 */
export function buildClosurePayload(details = {}, camp = {}, stage = '') {
  const closureType = normalizeClosureType(details.closureType);
  const selectedCategory = String(details.reasonCategory || '').trim();
  const tree = CAMP_CLOSURE_TAXONOMY[closureType];
  const taxonomyCategories = tree ? Object.keys(tree) : [];
  const reasonCategory = (
    selectedCategory && taxonomyCategories.includes(selectedCategory)
  )
    ? selectedCategory
    : resolveClosureReasonCategory(closureType, details.reasonCategory, camp, stage);
  const subReasonMeta = findClosureSubReason(
    closureType,
    reasonCategory,
    details.subReason,
  );
  const chargeableStatus = String(details.chargeableStatus || '').trim();
  const payload = {
    closureType,
    reasonCategory,
    subReason: details.subReason,
    reasonCode: details.subReason,
    closureReasonCode: details.subReason,
    closureRemarks: String(details.remarks || '').trim(),
    subReasonLabel: subReasonMeta?.label || '',
  };
  if (CHARGEABLE_STATUSES.includes(chargeableStatus)) {
    payload.chargeableStatus = chargeableStatus;
  }
  return payload;
}

export function formatClosureSummary(camp = {}) {
  const type = normalizeClosureType(camp.assignmentRefusalReason || camp.closureType || '');
  const category = camp.closureReasonCategory || '';
  const subReason = camp.closureSubReasonLabel
    || findClosureSubReason(type, category, camp.closureReasonCode || camp.closureSubReason)?.label
    || camp.closureReasonCode
    || '';
  if (!type && !subReason && !camp.cancellationReason) return '';
  return [type, category, subReason].filter(Boolean).join(' · ');
}
