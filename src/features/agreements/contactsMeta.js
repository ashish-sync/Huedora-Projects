/**
 * Client consumer for GET /contacts/meta (W4 CON-01 / CON-09).
 */

import { api } from '../../shared/api.js';
import {
  CONTACT_CATEGORIES,
  RESOURCE_TYPES,
  HCW_RESOURCE_TYPES,
  PROFESSIONS,
  CLIENT_PROFESSIONS,
  VENDOR_PROFESSIONS,
  HEALTHCARE_WORKER_PROFESSIONS,
  SUPPLY_CATEGORIES,
} from './contactPicklists.js';

let cached = null;

export function buildLocalContactsMetaFallback() {
  return {
    version: 'contacts-meta-local-fallback',
    contactCategories: CONTACT_CATEGORIES,
    directoryCreateCategories: CONTACT_CATEGORIES.filter((c) => c !== 'Vendor'),
    resourceTypes: RESOURCE_TYPES,
    hcwResourceTypes: HCW_RESOURCE_TYPES,
    professions: PROFESSIONS,
    clientProfessions: CLIENT_PROFESSIONS,
    vendorProfessions: VENDOR_PROFESSIONS,
    healthcareWorkerProfessions: HEALTHCARE_WORKER_PROFESSIONS,
    supplyCategories: SUPPLY_CATEGORIES,
  };
}

export async function fetchContactsMeta({ force = false } = {}) {
  if (!force && cached) return cached;
  try {
    const res = await api('/contacts/meta');
    const data = res?.data || res;
    if (data?.contactCategories) {
      cached = data;
      return data;
    }
  } catch {
    // fall through
  }
  cached = buildLocalContactsMetaFallback();
  return cached;
}

export function clearContactsMetaCache() {
  cached = null;
}
