/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildLocalAssetRequestsMetaFallback } from './assetRequestsMeta.js';
import { APPROVER_KEYS } from './requestApproval.js';

describe('assetRequestsMeta (W3 AST-04 / AST-05)', () => {
  it('fallback approval matrix uses ops. manager keys', () => {
    const meta = buildLocalAssetRequestsMetaFallback();
    expect(meta.approverKeys).toEqual(APPROVER_KEYS);
    expect(meta.approvalMatrix.REPAIR.requiredApproverKeys).toContain('ops. manager');
    expect(meta.approvalMatrix.TRAINING.requiredApproverKeys).toContain('ops. support team');
  });
});
