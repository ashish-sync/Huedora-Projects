/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { canReturnCampFromPayoutQueue } from './campPayoutReturnAccess.js';

describe('canReturnCampFromPayoutQueue (CAMP-010)', () => {
  it('allows Admin wildcard', () => {
    expect(canReturnCampFromPayoutQueue({ permissions: ['*'] })).toBe(true);
  });

  it('allows finance:payout-return capability', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:payout-return'],
        designation: 'Camp Coordinator',
      })
    ).toBe(true);
  });

  it('allows Admin / Super Admin systemRole', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        systemRole: 'Admin',
      })
    ).toBe(true);
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        systemRole: 'Super Admin',
      })
    ).toBe(true);
  });

  it('allows Accounts role and Ops Support Team / Manager designations', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        roles: [{ name: 'Accounts' }],
      })
    ).toBe(true);
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        designation: 'Accounts',
      })
    ).toBe(true);
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        designation: 'Ops Support Team',
      })
    ).toBe(true);
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        designation: 'Ops. Manager',
      })
    ).toBe(true);
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        designation: 'Manager',
      })
    ).toBe(true);
  });

  it('allows Lead Technology designation with en-dash', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        designation: 'Lead – Technology & Process Implementation',
      })
    ).toBe(true);
  });

  it('denies email / name alone (no person allowlist)', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        email: 'zohra@tylocare.com',
        fullName: 'Zohra Sawant',
      })
    ).toBe(false);
  });

  it('denies Camp Coordinator with only finance:write', () => {
    expect(
      canReturnCampFromPayoutQueue({
        permissions: ['finance:write'],
        roles: [{ name: 'Camp Coordinator' }],
        designation: 'Healthcare Camp Coordinator',
      })
    ).toBe(false);
  });
});
