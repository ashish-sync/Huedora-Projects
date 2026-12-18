import { describe, expect, it } from 'vitest';
import { applyClassificationCategoryChange, isExpiryLocked } from './productMasterConfig.js';

describe('Expiry Applicable', () => {
  it('can be chosen for Consumables and stays No for devices', () => {
    expect(isExpiryLocked('Consumable')).toBe(false);
    expect(isExpiryLocked('Medical Device')).toBe(true);
    expect(isExpiryLocked('Non-Medical Device')).toBe(true);
  });

  it('starts at Yes when Consumable is picked, then keeps the choice', () => {
    const device = { productType: 'Medical Device', productClassification: 'Medical', expiryApplicable: false };
    const picked = applyClassificationCategoryChange('Medical', 'Consumable', device);
    expect(picked.expiryApplicable).toBe(true);
    const kept = applyClassificationCategoryChange('Non-Medical', 'Consumable', { ...picked, expiryApplicable: false });
    expect(kept.productType).toBe('Consumable');
    expect(kept.expiryApplicable).toBe(false);
    expect(applyClassificationCategoryChange('Medical', 'Device', picked).expiryApplicable).toBe(false);
  });
});
