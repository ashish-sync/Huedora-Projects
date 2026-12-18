import { describe, expect, it } from 'vitest';
import { recordToForm, validateClientMasterForm } from './clientMasterValidation.js';

const validBase = {
  programName: 'Wellness Program',
  campType: 'Corporate',
  clientName: 'Acme Health',
  campName: 'BMD',
  spocNumber: '',
  assignedUserEmails: '',
};

describe('validateClientMasterForm', () => {
  it('requires core client master fields', () => {
    const errors = validateClientMasterForm({});
    expect(errors.programName).toBeTruthy();
    expect(errors.campType).toBeTruthy();
    expect(errors.clientName).toBeTruthy();
    expect(errors.campName).toBeTruthy();
  });

  it('rejects partial SPOC mobile numbers', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocNumber: '98765',
    });
    expect(errors.spocNumber).toBe('SPOC mobile number must be exactly 10 digits');
  });

  it('accepts a valid 10-digit SPOC number', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocNumber: '9876543210',
    });
    expect(errors.spocNumber).toBeUndefined();
  });

  it('rejects invalid SPOC email addresses', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocEmail: 'not-an-email',
    });
    expect(errors.spocEmail).toContain('SPOC email address');
  });

  it('accepts a valid SPOC email address', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocEmail: 'spoc@client.com',
    });
    expect(errors.spocEmail).toBeUndefined();
  });

  it('accepts comma-separated SPOC email addresses', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocEmail: 'spoc@client.com, ops@client.in',
    });
    expect(errors.spocEmail).toBeUndefined();
  });

  it('rejects invalid emails in a SPOC email list', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      spocEmail: 'spoc@client.com, not-an-email',
    });
    expect(errors.spocEmail).toContain('not-an-email');
  });

  it('rejects invalid assigned user email lists', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      assignedUserEmails: 'valid@client.com, not-an-email',
    });
    expect(errors.assignedUserEmails).toContain('not-an-email');
  });

  it('accepts comma-separated assigned user emails', () => {
    const errors = validateClientMasterForm({
      ...validBase,
      assignedUserEmails: 'ops@client.com, user@client.in',
    });
    expect(errors.assignedUserEmails).toBeUndefined();
  });
});

describe('recordToForm billing', () => {
  it('prefers Client-canonical billing DTO (including extra address lines)', () => {
    const form = recordToForm({
      billingAddress: 'Pune HQ',
      billing: { address: 'Pune HQ\n3rd Floor, Extra Landmark', gstin: '27AABCU9603R1ZM' },
      clientName: 'Acme',
      programName: 'Wellness',
      campName: 'BMD',
      campType: 'HCW Only',
    });
    expect(form.billingAddress).toBe('Pune HQ\n3rd Floor, Extra Landmark');
    expect(form.billingGstin).toBe('27AABCU9603R1ZM');
  });
});

describe('recordToForm client name', () => {
  it('prefers nested live client.name over denormalized clientName', () => {
    const form = recordToForm({
      clientName: 'Stale Program Name',
      client: { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Live Company Name', code: 'LIVE' },
      programName: 'Wellness',
      campName: 'BMD',
      campType: 'HCW Only',
    });
    expect(form.clientName).toBe('Live Company Name');
    expect(form.clientCode).toBe('LIVE');
    expect(form.clientId).toBe('aaaaaaaaaaaaaaaaaaaaaaaa');
  });

  it('maps billerOrgProfileId and resolves org display name', () => {
    const form = recordToForm(
      {
        clientName: 'Acme',
        billerOrgProfileId: 'org-1',
        programName: 'Wellness',
        campName: 'BMD',
        campType: 'HCW Only',
      },
      { orgOptions: [{ _id: 'org-1', name: 'Tylo Care' }] },
    );
    expect(form.billerOrgProfileId).toBe('org-1');
    expect(form.billerOrgName).toBe('Tylo Care');
  });
});

describe('Booking Notice validation', () => {
  it('rejects Booking Notice text without hours or days', async () => {
    const { validateClientMasterForm } = await import('./clientMasterValidation.js');
    expect(validateClientMasterForm({ requestTimeline: 'ASAP' }).requestTimeline).toMatch(/Booking Notice/);
    expect(validateClientMasterForm({ requestTimeline: 'Minimum 24 working hours' }).requestTimeline).toBeUndefined();
    expect(validateClientMasterForm({ requestTimeline: '' }).requestTimeline).toBeUndefined();
  });
});
