import { describe, expect, it } from 'vitest';
import {
  buildAssociatedProductCandidates,
  formatAssociatedProductLabels,
  resolveAssociatedProducts,
} from './productMasterConfig.js';

describe('associated product helpers', () => {
  const catalog = Array.from({ length: 50 }, (_, i) => ({
    _id: `id-${i + 1}`,
    code: `CON${String(i + 1).padStart(4, '0')}`,
    name: `Consumable ${i + 1}`,
    productType: 'Consumable',
    productCategory: 'Medical Consumable',
  }));

  it('resolveAssociatedProducts keeps selection order and placeholders', () => {
    const selected = resolveAssociatedProducts(['id-3', 'missing-1', 'id-1'], catalog);
    expect(selected.map((p) => p._id)).toEqual(['id-3', 'missing-1', 'id-1']);
    expect(selected[1]._missing).toBe(true);
    expect(selected[0].code).toBe('CON0003');
  });

  it('buildAssociatedProductCandidates always lists selected first even beyond search slice', () => {
    const selectedIds = ['id-45', 'id-48', 'id-2'];
    const { selected, matches } = buildAssociatedProductCandidates({
      catalog,
      selectedIds,
      editingId: 'device-1',
      allowedTypes: ['Peripheral', 'Consumable', 'Spare Part', 'Document', 'Other'],
      query: '',
      searchLimit: 5,
    });

    expect(selected.map((p) => p._id)).toEqual(['id-45', 'id-48', 'id-2']);
    expect(matches).toHaveLength(5);
    expect(matches.every((p) => !selectedIds.includes(p._id))).toBe(true);
  });

  it('formatAssociatedProductLabels joins codes and names', () => {
    const products = [
      { code: 'CON0001', name: 'Probe' },
      { code: 'PER0002', brand: 'Acme', model: 'Cable' },
    ];
    expect(formatAssociatedProductLabels(products, 'code')).toBe('CON0001; PER0002');
    expect(formatAssociatedProductLabels(products, 'name')).toBe('Probe; Acme — Cable');
  });
});
