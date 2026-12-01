/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildLocalNotificationMetaFallback } from './notificationMeta.js';
import { APPROVAL_REQUEST_TYPES } from './notificationLinks.js';

describe('notificationMeta (W5)', () => {
  it('includes CALENDAR_AVAILABILITY_REQUEST in approval types (parity with Server)', () => {
    expect(APPROVAL_REQUEST_TYPES).toContain('CALENDAR_AVAILABILITY_REQUEST');
    const meta = buildLocalNotificationMetaFallback();
    expect(meta.approvalRequestTypes).toContain('CALENDAR_AVAILABILITY_REQUEST');
  });
});
