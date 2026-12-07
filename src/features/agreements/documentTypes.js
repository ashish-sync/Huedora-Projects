/**
 * Client mirror of Server `modules/templates/documentTypes.js` (DOC-01).
 * Keep values identical — Server validates; Client drives Document Master picklist.
 */

export const DOCUMENT_TYPES = Object.freeze([
  { value: 'LEASE', label: 'Lease' },
  { value: 'TEMPORARY_OWNERSHIP', label: 'Temporary ownership' },
  { value: 'LETTER', label: 'Letter' },
  { value: 'OTHER', label: 'Other' },
  { value: 'TYLO_TRAINING_CERTIFICATE', label: 'TYLO Training Certificate' },
]);

export const DOCUMENT_TYPE_VALUES = Object.freeze(DOCUMENT_TYPES.map((d) => d.value));

export function documentTypeLabel(value) {
  return DOCUMENT_TYPES.find((d) => d.value === value)?.label || value || '-';
}
