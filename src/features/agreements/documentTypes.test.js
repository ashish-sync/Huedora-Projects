import { describe, it, expect } from 'vitest';
import { DOCUMENT_TYPE_VALUES, documentTypeLabel } from './documentTypes.js';

describe('documentTypes (client DOC-01)', () => {
  it('matches Server picklist — includes LETTER and OTHER (no LEASE-only collapse)', () => {
    expect(DOCUMENT_TYPE_VALUES).toEqual([
      'LEASE',
      'TEMPORARY_OWNERSHIP',
      'LETTER',
      'OTHER',
    ]);
    expect(documentTypeLabel('LETTER')).toBe('Letter');
    expect(documentTypeLabel('OTHER')).toBe('Other');
  });
});
