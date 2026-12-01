import { describe, it, expect } from 'vitest';
import {
  APPROVER_KEYS,
  approvalRuleLabel,
  canApproveRequestType,
  requiredApproverKeysForType,
  userMatchesApproverKeys,
} from './requestApproval.js';

describe('requestApproval (client — mirrors Server AST-05)', () => {
  const can = (perm) => perm === '*';
  const canNone = () => false;

  it('maps request types to Server canonical keys', () => {
    expect(requiredApproverKeysForType('REPAIR')).toEqual([
      APPROVER_KEYS.OPERATIONS_LEADER,
      APPROVER_KEYS.TRAINING_MANAGER,
    ]);
    expect(requiredApproverKeysForType('MAINTENANCE')).toEqual([
      'ops. manager',
      'ops. support team',
    ]);
    expect(requiredApproverKeysForType('LOGISTICS')).toEqual(['ops. manager']);
    expect(requiredApproverKeysForType('MOVEMENT')).toEqual(['ops. manager']);
    expect(requiredApproverKeysForType('TRAINING')).toEqual(['ops. support team']);
    expect(requiredApproverKeysForType('HIRING')).toEqual(['ops. manager']);
    expect(requiredApproverKeysForType('REIMBURSEMENT')).toEqual([]);
  });

  it('matches Ops. Manager / Ops. Support Team and pre-rename aliases', () => {
    expect(canApproveRequestType({ designation: 'Ops. Manager' }, canNone, 'REPAIR')).toBe(true);
    expect(canApproveRequestType({ designation: 'Manager' }, canNone, 'REPAIR')).toBe(true);
    expect(canApproveRequestType({ designation: 'Operations Leader' }, canNone, 'REPAIR')).toBe(
      true
    );
    expect(
      canApproveRequestType({ designation: 'Ops. Support Team' }, canNone, 'MAINTENANCE')
    ).toBe(true);
    expect(canApproveRequestType({ designation: 'Ops Support Team' }, canNone, 'MAINTENANCE')).toBe(
      true
    );
    expect(canApproveRequestType({ designation: 'Training Manager' }, canNone, 'TRAINING')).toBe(
      true
    );
    expect(canApproveRequestType({ designation: 'Camp Coordinator' }, canNone, 'REPAIR')).toBe(
      false
    );
    expect(canApproveRequestType({ designation: 'Product Manager' }, can, 'REPAIR')).toBe(true);
  });

  it('enforces type-specific matrix (Logistics/Hiring vs Training)', () => {
    const ops = { designation: 'Ops. Manager' };
    const support = { designation: 'Ops. Support Team' };
    expect(canApproveRequestType(ops, canNone, 'LOGISTICS')).toBe(true);
    expect(canApproveRequestType(support, canNone, 'LOGISTICS')).toBe(false);
    expect(canApproveRequestType(ops, canNone, 'HIRING')).toBe(true);
    expect(canApproveRequestType(support, canNone, 'HIRING')).toBe(false);
    expect(canApproveRequestType(support, canNone, 'TRAINING')).toBe(true);
    expect(canApproveRequestType(ops, canNone, 'TRAINING')).toBe(false);
    expect(userMatchesApproverKeys(support, ['ops. support team'])).toBe(true);
  });

  it('labels match Server matrix copy', () => {
    expect(approvalRuleLabel('REPAIR')).toMatch(/Ops\. Manager/);
    expect(approvalRuleLabel('REPAIR')).toMatch(/Admin/);
    expect(approvalRuleLabel('TRAINING')).toMatch(/Ops\. Support Team/);
    expect(approvalRuleLabel('HIRING')).toMatch(/Ops\. Manager/);
    expect(approvalRuleLabel('LOGISTICS')).not.toMatch(/Reporting Manager/);
  });
});
