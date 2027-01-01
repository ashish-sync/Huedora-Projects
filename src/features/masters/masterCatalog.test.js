import { describe, expect, it } from 'vitest';
import { masterRequestRows, requestableEntitiesForModule, validateMasterPayload } from './masterCatalog.js';

describe('Master One requests', () => {
  it('shows the approver the values asked for, without ids or blanks', () => {
    const rows = masterRequestRows({
      masterModule: 'camp',
      masterEntity: 'pin-codes',
      masterPayload: { pinCode: '411001', state: 'Maharashtra', zone: '', district: 'Pune', stateId: 'st_1' },
    });
    expect(rows.map((r) => `${r.label}: ${r.value}`)).toEqual([
      'Module: Camp One',
      'Master: PIN Geography',
      'PIN Code: 411001',
      'State: Maharashtra',
      'District: Pune',
    ]);
  });

  it('offers only masters that can be added from a request', () => {
    expect(requestableEntitiesForModule('document').map((e) => e.id)).toEqual(['contacts', 'templates', 'signatures']);
    expect(requestableEntitiesForModule('movement').map((e) => e.label)).toEqual(['Vendor Master', 'Expense Master']);
  });

  it('asks for a contact as the Contact Directory does, and shows only the end of an Aadhaar number', () => {
    const contact = { contactCategory: 'Client', name: 'Asha', organization: 'Acme' };
    expect(validateMasterPayload('contacts', contact)).toBe('Contact Number is required');
    expect(validateMasterPayload('contacts', { ...contact, contact: '9876543210', upiId: 'asha' })).toBe('UPI ID must contain @');
    expect(validateMasterPayload('contacts', { ...contact, contact: '9876543210' })).toBe('');
    const rows = masterRequestRows({ masterModule: 'document', masterEntity: 'contacts', masterPayload: { aadhaarNumber: '123456789012' } });
    expect(rows.map((r) => `${r.label}: ${r.value}`).slice(2)).toEqual(['Aadhaar Number: ••••9012']);
  });

  it('asks for the state and district to be picked from the list', () => {
    const typed = { pinCode: '411001', state: 'Maharashtra', district: 'Pune' };
    expect(validateMasterPayload('pin-codes', typed)).toBe('Select a State from the list');
    expect(validateMasterPayload('pin-codes', { ...typed, stateId: 's', districtId: 'd' })).toBe('');
  });
});
