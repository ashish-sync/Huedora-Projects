import {
  assetOneDetailPath,
  campManageEditPath,
  documentOneDetailPath,
  financeVendorBillPath,
  MODULE_PATH,
  FINANCE_PATH,
  CAMP_PATH,
} from '../../shared/moduleRoutes.js';

/** Deep-link path for a notification entity, or null if unknown. */
export function notificationEntityPath(n) {
  if (n?.meta?.deepLinkHint === 'camp_manage' && !n?.entityId) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(n.meta.campDate || '')) {
      return `${CAMP_PATH.MANAGE}?stage=execution&dateFrom=${n.meta.campDate}&dateTo=${n.meta.campDate}`;
    }
    return CAMP_PATH.MANAGE;
  }
  if (!n?.entityType || !n?.entityId) {
    if (n?.meta?.deepLinkHint === 'camp_manage') {
      return CAMP_PATH.MANAGE;
    }
    if (n?.meta?.deepLinkHint === 'verification_one') {
      return MODULE_PATH.VERIFICATION_ONE;
    }
    return null;
  }
  const id = String(n.entityId);
  switch (String(n.entityType)) {
    case 'camp_ops_camp':
    case 'Camp':
      return campManageEditPath(id);
    case 'AssetRequest':
      return `${MODULE_PATH.REQUEST_ONE}?requestId=${encodeURIComponent(id)}`;
    case 'Movement':
      // Legacy Movement notifications → Request One Goods Issuance (same id space after cutover)
      return `${MODULE_PATH.REQUEST_ONE}?requestId=${encodeURIComponent(id)}`;
    case 'Asset':
      return assetOneDetailPath(id);
    case 'Agreement':
      return documentOneDetailPath(id);
    case 'VerificationRecord':
      return `${MODULE_PATH.VERIFICATION_ONE}?recordId=${encodeURIComponent(id)}`;
    case 'FinanceCommercialDocument':
      return `${FINANCE_PATH.BILLING}?docId=${encodeURIComponent(id)}`;
    case 'FinanceInvoice':
      return financeVendorBillPath(id);
    case 'PicklistSuggestion':
      return `${MODULE_PATH.MASTER_ONE}?scope=document&entity=picklist-approvals`;
    case 'access_check':
      return `${MODULE_PATH.ACCESS_CONTROL}?tab=check`;
    case 'email_delivery':
      return '/email-centre?tab=activity&status=queued';
    case 'whatsapp_conversation':
      return `/whatsapp-centre?c=${encodeURIComponent(id)}`;
    case 'CalendarEvent':
      return `${MODULE_PATH.DASHBOARD}?tab=todo&eventId=${encodeURIComponent(id)}`;
    default:
      return null;
  }
}

export function priorityLabel(priority) {
  const p = String(priority || 'informational').toLowerCase();
  if (p === 'critical') return 'Critical';
  if (p === 'important') return 'Important';
  return 'Informational';
}

export function priorityClass(priority) {
  const p = String(priority || 'informational').toLowerCase();
  return `nc-priority nc-priority--${p}`;
}

/**
 * Types that always mean “action required from a reporting manager” (Approvals).
 * Request One uses ASSET_REQUEST_APPROVAL / MOVEMENT_APPROVAL + “needs approval” title / kind.
 */
/** Keep identical to Server APPROVAL_REQUEST_TYPES (W5 NOTIF-03). */
export const APPROVAL_REQUEST_TYPES = Object.freeze([
  'PICKLIST_SUGGESTION',
  'CAMP_HCW_GAP_APPROVAL',
  'CAMP_T2_APPROVAL',
  'ASSET_CREATE_APPROVAL',
  'COMMERCIAL_SUBMIT',
  'VENDOR_BILL_VERIFIED',
  'CALENDAR_AVAILABILITY_REQUEST',
]);

const CAMP_FYI_NOTIFICATION_TYPES = new Set([
  'CAMP_REVIEW',
  'CAMP_APPROVED',
  'CAMP_REJECTED',
  'CAMP_INFO_REQUESTED',
  'CAMP_REVIEW_OVERDUE',
  'CAMP_EXECUTION_OVERDUE',
  'CAMP_OFF_HOURS',
  'CAMP_WEEKEND_ATTENTION',
  'CAMP_BULK_SUCCESS',
  'CAMP_BULK_PARTIAL',
  'CAMP_BULK_REJECT',
  'CAMP_CANCELLED_TYLO',
  'CAMP_INFO_UNANSWERED',
  'CAMP_WEATHER_RISK',
]);

function isCampFyiNotificationType(type) {
  return CAMP_FYI_NOTIFICATION_TYPES.has(String(type || '').trim().toUpperCase());
}

/**
 * True when the inbox item is a reporting-manager approval request
 * (Request One, picklist, HCW gap override, etc.).
 * Routine Camp One “needs review” notices are FYI even on legacy rows.
 */
export function isReviewNotification(n = {}) {
  const kind = String(n?.meta?.kind || n?.kind || '').toLowerCase();
  if (kind === 'review') return true;
  return String(n?.meta?.involvement || '').toLowerCase() === 'review';
}

export function isApprovalRequestNotification(n = {}) {
  const type = String(n?.type || '').trim().toUpperCase();
  const kind = String(n?.meta?.kind || n?.kind || '').toLowerCase();
  if (kind === 'review' || kind === 'escalate') return false;
  if (isCampFyiNotificationType(type)) return false;

  if (kind === 'approval') return true;
  if (kind === 'update') return false;

  if (APPROVAL_REQUEST_TYPES.includes(type)) return true;

  const title = String(n?.title || '').toLowerCase();
  if (/reporting manager/.test(title) && /approval|approve/.test(title)) return true;
  if (/needs (approval|review)/i.test(title)) return true;
  if (/approval required|awaiting approval|pending approval/i.test(title)) return true;

  if (type === 'ASSET_REQUEST_APPROVAL' || type === 'MOVEMENT_APPROVAL') {
    return /needs approval/.test(title);
  }
  return false;
}

/** Human category for inbox grouping / chips. */
export function categoryLabel(n) {
  if (isApprovalRequestNotification(n)) return 'Approval';
  if (isReviewNotification(n)) return 'Review';
  const type = String(n?.type || '');
  const module = String(n?.module || 'system').toLowerCase();
  if (/BULK/i.test(type)) return 'Bulk action';
  if (/OVERDUE|REJECT|CRITICAL|IMPORT_ERRORS|RETENTION/i.test(type)) return 'Alert';
  if (module === 'camp') return 'Camp';
  if (module === 'finance') return 'Finance';
  if (module === 'assets') return 'Assets';
  if (module === 'documents') return 'Documents';
  if (module === 'masters') return 'Masters';
  return 'System';
}
