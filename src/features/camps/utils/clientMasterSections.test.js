import { describe, expect, it } from 'vitest';
import { applyClientMasterServerTouch, buildSectionPayload } from './clientMasterSections.js';

describe('applyClientMasterServerTouch', () => {
  it('copies updatedAt from server record after file mutations', () => {
    const next = applyClientMasterServerTouch(
      { updatedAt: '2026-01-01T00:00:00.000Z', campTermsFiles: [] },
      { updatedAt: '2026-01-02T00:00:00.000Z', campTermsFiles: [{ id: 'f1' }] },
    );
    expect(next.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(next.campTermsFiles).toEqual([]);
  });

  it('returns same form reference when updatedAt is unchanged', () => {
    const form = { updatedAt: '2026-01-02T00:00:00.000Z' };
    const next = applyClientMasterServerTouch(form, { updatedAt: '2026-01-02T00:00:00.000Z' });
    expect(next).toBe(form);
  });
});

describe('buildSectionPayload clientInfo', () => {
  it('sends biller organisation on Client Information save', () => {
    const payload = buildSectionPayload('clientInfo', {
      clientId: 'c1',
      updatedAt: '2026-01-02T00:00:00.000Z',
      clientName: 'Acme',
      clientCode: 'ACME',
      displayName: 'Acme Portal',
      billerOrgProfileId: 'org-1',
      isActive: true,
    });
    expect(payload.billerOrgProfileId).toBe('org-1');
    expect(payload.clientName).toBe('Acme');
    expect(payload.billingAddress).toBeUndefined();
  });
});

describe('CLIENT_MASTER_SECTIONS', () => {
  it('does not expose Billing & Tax or portal brand on program form', async () => {
    const { CLIENT_MASTER_SECTIONS } = await import('./clientMasterSections.js');
    expect(CLIENT_MASTER_SECTIONS.some((s) => s.id === 'billing')).toBe(false);
    expect(CLIENT_MASTER_SECTIONS.some((s) => s.id === 'territories')).toBe(false);
    const clientInfo = CLIENT_MASTER_SECTIONS.find((s) => s.id === 'clientInfo');
    expect(clientInfo.fields).toContain('billerOrgProfileId');
    expect(clientInfo.fields).not.toContain('portalBrandImage');
  });
});
