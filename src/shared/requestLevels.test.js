import { describe, expect, it } from 'vitest';
import { canOpenMasters } from './masterAccess.js';
import { canRaiseAnyRequest, canRaiseTopic, canRaiseType, canRequestMaster } from './requestLevels.js';

const holding = (...keys) => (key) => keys.includes(key);

describe('Request level', () => {
  it('Request on the Request One row covers every kind', () => {
    const can = holding('asset-requests:request');
    for (const type of ['SERVICE', 'LOGISTICS', 'TRAINING', 'HIRING', 'MASTER_ADD']) expect(canRaiseType(can, type)).toBe(true);
    expect(canRequestMaster(can, 'document')).toBe(true);
  });

  it('Request on one module covers that module only', () => {
    const can = holding('assets:request');
    expect(canRaiseAnyRequest(can)).toBe(true);
    expect(canRaiseType(can, 'SERVICE')).toBe(true);
    expect(canRaiseTopic(can, 'Asset Request')).toBe(true);
    expect(canRaiseTopic(can, 'IT Support')).toBe(false);
    expect(canRaiseType(can, 'HIRING')).toBe(false);
  });

  it('keeps the two halves of Master One apart', () => {
    const can = holding('masters:products:request');
    expect(canRequestMaster(can, 'inventory')).toBe(true);
    expect(canRequestMaster(can, 'document')).toBe(false);
    expect(canOpenMasters(can)).toBe(false);
  });

  it('opens nothing for someone with no access', () => {
    expect(canRaiseAnyRequest(holding())).toBe(false);
    expect(canOpenMasters(holding('logistics:write', 'agreements:write'))).toBe(false);
  });
});
