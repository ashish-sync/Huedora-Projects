import { api } from './api.js';
import { cachedGet, clearApiCache } from './apiCache.js';

/**
 * Cached Contact Directory list fetches for picker pages.
 * Avoids refetch storms when Logistics / Movements / Finance remount.
 */
export function fetchContactsList({
  limit = 200,
  contactCategory = '',
  resourceType = '',
  fullDirectory = false,
  ttlMs = 2 * 60 * 1000,
  useCache = true,
  signal = null,
} = {}) {
  const lim = Math.max(1, Math.min(2000, Number(limit) || 200));
  const cat = String(contactCategory || '').trim();
  const rt = String(resourceType || '').trim();
  const params = new URLSearchParams({ limit: String(lim) });
  if (cat) params.set('contactCategory', cat);
  if (rt) params.set('resourceType', rt);
  if (fullDirectory) params.set('fullDirectory', '1');
  const cacheKey = `contacts:list:v1:${params.toString()}`;

  const loader = async () => {
    const res = await api(`/contacts?${params}`, signal ? { signal } : {});
    return Array.isArray(res?.data) ? res.data : [];
  };

  if (!useCache || signal) return loader();
  return cachedGet(cacheKey, loader, { ttlMs });
}

/**
 * Everyone in Contact Directory, for the lists where a form picks a person: Healthcare Workers, Service
 * Providers and the people who work through them, Resources, Vendors. Never a first page of them.
 */
export function fetchDirectoryPeople() {
  return cachedGet('contacts:list:people', async () => {
    const res = await api('/contacts/people');
    return Array.isArray(res?.data) ? res.data : [];
  }, { ttlMs: 2 * 60 * 1000 });
}

/** One line per person; the provider's name tells apart two workers with the same name. */
export function personOptionLabel(person) {
  const via = person?.serviceProviderName ? ` (${person.serviceProviderName})` : '';
  return `${person?.name || 'Unnamed'}${via}${person?.city ? `: ${person.city}` : ''}`;
}

export function clearContactsListCache() {
  clearApiCache('contacts:list:');
}

/** Call after Contact Directory create/update/import so pickers see fresh rows. */
export function invalidateContactsCaches() {
  clearContactsListCache();
  clearApiCache('hcw-contacts:');
  clearApiCache('hcw-assign-facets:');
}
