/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildLocalAssetsMetaFallback, LOCAL_ASSET_TRANSITIONS } from './assetsMeta.js';

describe('assetsMeta (W3 AST-01)', () => {
  it('local fallback matches Server lifecycle graph', () => {
    const meta = buildLocalAssetsMetaFallback();
    expect(meta.assetStatuses[0]).toBe('Purchased');
    expect(meta.assetTransitions.Purchased).toEqual(['Received']);
    expect(meta.assetTransitions.Disposed).toEqual([]);
    expect(LOCAL_ASSET_TRANSITIONS.Available).toContain('Repair');
  });
});
