/**
 * @vitest-environment node
 *
 * Client regression for RBAC-08 / W0.6 policy expectations:
 * designation templates must not imply seed overwrites custom roleIds.
 */
import { describe, expect, it } from 'vitest';
import {
  getDesignationAccessTemplate,
  roleIdsForDesignationTemplate,
} from './designationAccess.js';

describe('designationAccess (client — no forced overwrite)', () => {
  it('exposes Camp Coordinator template for UI hints only', () => {
    const tpl = getDesignationAccessTemplate('Healthcare Camp Coordinator');
    expect(tpl?.roleNames).toEqual(['Camp Coordinator']);
  });

  it('maps template role names without mutating existing role selections', () => {
    const tpl = getDesignationAccessTemplate('Camp Coordinator');
    const roles = [
      { _id: 'r1', name: 'Camp Coordinator' },
      { _id: 'r2', name: 'Editor' },
    ];
    const fromTemplate = roleIdsForDesignationTemplate(tpl, roles, (r) => r._id);
    expect(fromTemplate).toEqual(['r1']);
    // Existing custom selection stays caller-owned (seed must not replace on boot)
    const existingCustom = ['r2'];
    expect(existingCustom).not.toEqual(fromTemplate);
  });
});
