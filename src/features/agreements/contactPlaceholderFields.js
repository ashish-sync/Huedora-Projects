/** Map Document One template placeholders to Contact Directory fields. */

import { isAssetRegistryPlaceholder } from './assetPlaceholderFields.js';

function normToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

export function placeholderContactField(placeholder) {
  if (isAssetRegistryPlaceholder(placeholder)) return null;

  const key = normToken(placeholder?.key);
  const label = normToken(placeholder?.label);
  const haystack = `${key} ${label}`.trim();

  if (
    haystack.includes('pin code') ||
    haystack.includes('pincode') ||
    haystack.includes('postal') ||
    haystack.split(' ').includes('pin') ||
    haystack.split(' ').includes('zip')
  ) {
    return 'pinCode';
  }
  if (haystack.includes('district')) return 'district';
  if (haystack.includes('city')) return 'city';
  if (haystack.includes('state') && !haystack.includes('state id')) return 'state';
  if (haystack.includes('address') || haystack.includes('street')) return 'address';
  if (
    haystack.includes('organization') ||
    haystack.includes('organisation') ||
    haystack.includes('company')
  ) {
    return 'organization';
  }
  if (haystack.includes('profession') || haystack.includes('designation')) {
    return 'profession';
  }
  if (haystack.includes('email')) return 'email';
  if (
    haystack.includes('mobile') ||
    haystack.includes('phone') ||
    haystack.includes('contact number') ||
    haystack === 'contact'
  ) {
    return 'phone';
  }
  // Only recipient / party identity — not "Name of Training Program", "Name of Trainer", etc.
  const nameTokens = [key, label].filter(Boolean);
  const isRecipientName = nameTokens.some((token) => (
    token === 'name'
    || token === 'name here'
    || token.includes('signer')
    || token.includes('recipient')
    || token.includes('party name')
    || token.includes('contact name')
    || token.includes('full name')
  ));
  if (isRecipientName) return 'name';
  return null;
}

function contactValue(contact, field) {
  if (!contact || !field) return '';
  if (field === 'phone') {
    return String(contact.contact || contact.mobile || '').trim();
  }
  return String(contact[field] || '').trim();
}

/**
 * Apply Contact Directory values into placeholder form state.
 * Contact is applied before asset snapshots so asset fields still win on overlap.
 * Pass skipKeys for fields the user already edited; onlyIfEmpty skips non-blank values.
 */
export function applyContactSnapshotToPlaceholders(placeholders, contact, prev = {}, options = {}) {
  if (!contact) return prev;
  const skipKeys = options.skipKeys instanceof Set ? options.skipKeys : new Set(options.skipKeys || []);
  const onlyIfEmpty = Boolean(options.onlyIfEmpty);
  const next = { ...prev };
  for (const p of placeholders || []) {
    const field = placeholderContactField(p);
    if (!field) continue;
    if (skipKeys.has(p.key)) continue;
    if (onlyIfEmpty && String(next[p.key] || '').trim()) continue;
    const value = contactValue(contact, field);
    if (value) next[p.key] = value;
  }
  return next;
}
