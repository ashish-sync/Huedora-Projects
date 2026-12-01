/**
 * Client consumer for GET /asset-requests/meta (W3 AST-04 / AST-05).
 */

import { api } from '../../shared/api.js';
import { APPROVER_KEYS, requiredApproverKeysForType, approvalRuleLabel } from './requestApproval.js';

let cached = null;

export function buildLocalAssetRequestsMetaFallback() {
  const types = [
    'REPAIR',
    'MAINTENANCE',
    'LOGISTICS',
    'TRAINING',
    'REIMBURSEMENT',
    'HIRING',
    'OTHER',
    'MASTER_ADD',
  ];
  const approvalMatrix = {};
  for (const type of [...types, 'MOVEMENT']) {
    approvalMatrix[type] = {
      requiredApproverKeys: requiredApproverKeysForType(type),
      ruleLabel: approvalRuleLabel(type),
    };
  }
  return {
    version: 'asset-requests-meta-local-fallback',
    requestTypes: types,
    legacyRequestTypes: ['MOVEMENT'],
    approverKeys: APPROVER_KEYS,
    approvalMatrix,
  };
}

export async function fetchAssetRequestsMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/asset-requests/meta');
    const data = res?.data || res;
    if (data?.requestTypes) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalAssetRequestsMetaFallback();
  return cached;
}

export function clearAssetRequestsMetaCache() {
  cached = null;
}
