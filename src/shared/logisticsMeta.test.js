/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  buildLocalLogisticsInOutFallback,
  resolveProductTypesFromMeta,
  LOCAL_OUTWARD_DISPATCH_STATUSES,
  LOCAL_GOODS_ISSUE_PIPELINE_STAGES,
} from './logisticsMeta.js';
import { PRODUCT_TYPES } from './productTypes.js';

describe('logisticsMeta (W2 LOG-01 / LOG-04)', () => {
  it('fallback product types match Client PRODUCT_TYPES', () => {
    const meta = buildLocalLogisticsInOutFallback();
    expect(meta.productTypes).toEqual([...PRODUCT_TYPES]);
    expect(resolveProductTypesFromMeta(meta)).toEqual([...PRODUCT_TYPES]);
  });

  it('dispatch pipeline includes In transit stage (LOG-04)', () => {
    expect(LOCAL_OUTWARD_DISPATCH_STATUSES).toContain('POD Booked');
    expect(LOCAL_GOODS_ISSUE_PIPELINE_STAGES.find((s) => s.id === 'delivery')?.label).toBe(
      'In transit'
    );
  });
});
