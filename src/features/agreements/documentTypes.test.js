import { describe, it, expect } from 'vitest';
import { DOCUMENT_TYPE_VALUES, documentTypeLabel } from './documentTypes.js';

describe('documentTypes (client DOC-01)', () => {
  it('matches Server picklist — includes LETTER, OTHER, and TYLO Training Certificate', () => {
    expect(DOCUMENT_TYPE_VALUES).toEqual([
      'LEASE',
      'TEMPORARY_OWNERSHIP',
      'LETTER',
      'OTHER',
      'TYLO_TRAINING_CERTIFICATE',
    ]);
    expect(documentTypeLabel('LETTER')).toBe('Letter');
    expect(documentTypeLabel('OTHER')).toBe('Other');
    expect(documentTypeLabel('TYLO_TRAINING_CERTIFICATE')).toBe('TYLO Training Certificate');
  });
});

