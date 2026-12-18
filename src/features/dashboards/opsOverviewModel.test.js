import { describe, expect, it } from 'vitest';
import { axisTicks, buildAttention, describeChange, formatInrCompact } from './opsOverviewModel.js';

describe('formatInrCompact', () => {
  it('is exact below one lakh, then lakh, then crore', () => {
    expect(formatInrCompact(99999)).toBe('₹99,999');
    expect(formatInrCompact(1240000)).toBe('₹12.4 L');
    expect(formatInrCompact(9999999)).toBe('₹1 Cr');
    expect(formatInrCompact(-250000)).toBe('₹-2.5 L');
    expect(formatInrCompact(undefined)).toBe('₹0');
  });
});

describe('describeChange', () => {
  it('colours a change by whether it is good', () => {
    expect(describeChange(120, 100, { better: 'up' })).toEqual({ direction: 'up', tone: 'good', text: '20%' });
    expect(describeChange(80, 100, { better: 'up' })).toEqual({ direction: 'down', tone: 'bad', text: '20%' });
    expect(describeChange(120, 100)).toEqual({ direction: 'up', tone: 'neutral', text: '20%' });
    expect(describeChange(4, 6.5, { better: 'down', kind: 'points' }))
      .toEqual({ direction: 'down', tone: 'good', text: '2.5 pts' });
  });

  it('never divides by an empty previous period', () => {
    expect(describeChange(5, 0, { better: 'up' }).text).toBe('None before');
    expect(describeChange(0, 0).text).toBe('No change');
    expect(describeChange(5, undefined)).toBeNull();
  });
});

describe('buildAttention', () => {
  it('lists only non-zero items, most serious first', () => {
    const items = buildAttention({
      campOne: {
        chargeability: [{ key: 'Pending', qty: 3, href: '/c' }],
        punctuality: [{ key: 'Irregular', qty: 0 }],
      },
      assetOne: { statuses: [{ status: 'Lost/Stolen', qty: 2, href: '/a' }] },
      financeOne: { outstanding: { qty: 1, value: 500, href: '/f' } },
      movementOne: { closingBalance: { qty: -4, href: '/m' } },
    });
    expect(items.map((item) => [item.id, item.qty])).toEqual([
      ['lost', 2], ['outstanding', 1], ['stock', 4], ['chargeability', 3],
    ]);
    expect(buildAttention({})).toEqual([]);
  });
});

describe('axisTicks', () => {
  it('uses whole steps that cover the largest value', () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(axisTicks(1000)).toEqual([0, 500, 1000]);
  });
});
