/**
 * Client consumer for GET /notifications/meta (W5).
 */

import { api } from '../../shared/api.js';
import { APPROVAL_REQUEST_TYPES } from './notificationLinks.js';

let cached = null;

export const LOCAL_APPROVAL_TITLE_RE =
  'needs (approval|review)|approval required|awaiting approval|pending approval';

export function buildLocalNotificationMetaFallback() {
  return {
    version: 'notifications-meta-local-fallback',
    approvalRequestTypes: [...APPROVAL_REQUEST_TYPES],
    approvalTitleRegex: LOCAL_APPROVAL_TITLE_RE,
    linkCapabilities: {
      inboxDecisionTypes: [
        'PICKLIST_SUGGESTION',
        'CAMP_HCW_GAP_APPROVAL',
        'CAMP_T2_APPROVAL',
        'COMMERCIAL_SUBMIT',
        'ASSET_REQUEST_APPROVAL',
        'MOVEMENT_APPROVAL',
      ],
    },
  };
}

export async function fetchNotificationMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/notifications/meta');
    const data = res?.data || res;
    if (data?.approvalRequestTypes || data?.eventRegistry) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalNotificationMetaFallback();
  return cached;
}

export function clearNotificationMetaCache() {
  cached = null;
}
