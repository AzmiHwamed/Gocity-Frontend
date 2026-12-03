/**
 * Text that must never be translated: the brand, and people's and organisations' names.
 * Names are learned from API responses (firstName, lastName, organizationName), so a text node
 * that is only a name ("Maya", "Maya Santos") stays as written instead of being transliterated.
 */
const terms = new Set<string>(['GoCity', 'G', 'SmartTravel']);
const NAME_KEYS = new Set(['firstName', 'lastName', 'organizationName']);

export const isProtected = (text: string) => terms.has(text);

/** Records the names found anywhere in an API payload. */
export function learnNames(payload: unknown, depth = 0) {
  if (!payload || typeof payload !== 'object' || depth > 8) return;
  if (Array.isArray(payload)) { for (const item of payload) learnNames(item, depth + 1); return; }
  const record = payload as Record<string, unknown>;
  const first = typeof record.firstName === 'string' ? record.firstName.trim() : '';
  const last = typeof record.lastName === 'string' ? record.lastName.trim() : '';
  if (first) terms.add(first);
  if (last) terms.add(last);
  if (first && last) terms.add(`${first} ${last}`);
  for (const [key, value] of Object.entries(record)) {
    if (NAME_KEYS.has(key)) { if (key === 'organizationName' && typeof value === 'string' && value.trim()) terms.add(value.trim()); }
    else if (value && typeof value === 'object') learnNames(value, depth + 1);
  }
}
