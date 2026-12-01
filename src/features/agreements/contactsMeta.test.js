/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { buildLocalContactsMetaFallback } from './contactsMeta.js';
import { CONTACT_CATEGORIES, HEALTHCARE_WORKER_PROFESSIONS } from './contactPicklists.js';

describe('contactsMeta (W4 CON-01)', () => {
  it('includes all contact categories and HCW professions', () => {
    const meta = buildLocalContactsMetaFallback();
    expect(meta.contactCategories).toEqual(CONTACT_CATEGORIES);
    expect(meta.healthcareWorkerProfessions).toEqual(HEALTHCARE_WORKER_PROFESSIONS);
    expect(meta.directoryCreateCategories).not.toContain('Vendor');
  });
});
