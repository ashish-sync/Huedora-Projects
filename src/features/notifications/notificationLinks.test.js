import { describe, expect, it } from 'vitest';
import {
  categoryLabel,
  isApprovalRequestNotification,
  notificationEntityPath,
  priorityLabel,
} from './notificationLinks.js';

describe('notificationLinks', () => {
  it('deep-links assets to Asset One', () => {
    expect(
      notificationEntityPath({
        entityType: 'Asset',
        entityId: 'ast-1',
      }),
    ).toBe('/asset-one/assets/ast-1');
  });

  it('deep-links a waiting WhatsApp client to the conversation', () => {
    expect(
      notificationEntityPath({ entityType: 'whatsapp_conversation', entityId: 'wcv_1' }),
    ).toBe('/whatsapp-centre?c=wcv_1');
  });

  it('opens the day’s camps for the 9 AM alert', () => {
    expect(notificationEntityPath({ meta: { deepLinkHint: 'camp_manage', campDate: '2027-01-15' } }))
      .toBe('/camp-one/manage?stage=execution&dateFrom=2027-01-15&dateTo=2027-01-15');
    expect(notificationEntityPath({ meta: { deepLinkHint: 'camp_manage' } })).toBe('/camp-one/manage');
  });

  it('deep-links camp entities to manage edit', () => {
    expect(
      notificationEntityPath({
        entityType: 'camp_ops_camp',
        entityId: 'abc123',
      }),
    ).toBe('/camp-one/manage/abc123/edit');
  });

  it('deep-links bulk camp summaries to manage list', () => {
    expect(
      notificationEntityPath({
        type: 'CAMP_BULK_SUCCESS',
        meta: { deepLinkHint: 'camp_manage' },
      }),
    ).toBe('/camp-one/manage');
  });

  it('labels categories and severity', () => {
    expect(categoryLabel({ type: 'CAMP_BULK_PARTIAL', module: 'camp' })).toBe('Bulk action');
    expect(categoryLabel({ type: 'CAMP_REVIEW_OVERDUE', module: 'camp' })).toBe('Alert');
    expect(categoryLabel({ type: 'CAMP_APPROVED', module: 'camp' })).toBe('Camp');
    expect(priorityLabel('critical')).toBe('Critical');
  });

  it('deep-links picklist suggestions to Master One approvals', () => {
    expect(
      notificationEntityPath({
        entityType: 'PicklistSuggestion',
        entityId: 'sug1',
      }),
    ).toBe('/master-one?scope=document&entity=picklist-approvals');
  });

  it('deep-links vendor bills', () => {
    expect(
      notificationEntityPath({
        entityType: 'FinanceInvoice',
        entityId: 'bill-9',
      }),
    ).toBe('/finance-one/vendor-bills/bill-9');
  });

  it('separates approval requests from status updates', () => {
    expect(
      isApprovalRequestNotification({
        type: 'CAMP_REVIEW',
        title: 'Camp 26-08-0012 needs approval',
      }),
    ).toBe(false);
    expect(
      isApprovalRequestNotification({
        type: 'CAMP_REVIEW',
        title: 'Camp 1702 needs review',
        meta: { kind: 'approval' },
      }),
    ).toBe(false);
    expect(
      isApprovalRequestNotification({
        type: 'ASSET_REQUEST_APPROVAL',
        title: 'Hiring request HR-1 needs approval',
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'CAMP_HCW_GAP_APPROVAL',
        title: 'Camp 26-08-0012 needs approval — HCW gap under 30 minutes',
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'CAMP_T2_APPROVAL',
        title: 'Approval required — camp 26-11-0002 (scheduled camp date is within the next 2 days)',
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'ASSET_CREATE_APPROVAL',
        title: 'Approval required — new asset Probe X',
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'ASSET_REQUEST_APPROVAL',
        title: 'Hiring request HR-1 approved',
        meta: { kind: 'update' },
      }),
    ).toBe(false);
    expect(
      isApprovalRequestNotification({
        type: 'ASSET_REQUEST_APPROVAL',
        title: 'Weird title without cue',
        meta: { kind: 'approval' },
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'MOVEMENT_APPROVAL',
        title: 'Movement M-9 approved',
      }),
    ).toBe(false);
    expect(
      isApprovalRequestNotification({
        type: 'PICKLIST_SUGGESTION',
        title: 'New dropdown value needs approval',
      }),
    ).toBe(true);
    expect(
      isApprovalRequestNotification({
        type: 'CAMP_REVIEW_OVERDUE',
        title: 'Camp review overdue',
        kind: 'review',
        meta: { kind: 'review', involvement: 'review' },
      }),
    ).toBe(false);
  });
});

it('a manager who left opens Missing links', () => {
  expect(notificationEntityPath({ entityType: 'access_check', entityId: 'u1' })).toBe('/access-control?tab=check');
});
