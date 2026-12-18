/**
 * Insert text at the caret (replacing any selection). Returns null when it would not fit, so an
 * emoji is never cut in half by a length limit.
 */
export function insertAtCaret(value, text, { start, end, maxLength } = {}) {
  const current = String(value || '');
  const from = Math.min(start ?? current.length, current.length);
  const to = Math.max(from, Math.min(end ?? from, current.length));
  const next = current.slice(0, from) + text + current.slice(to);
  if (maxLength && next.length > maxLength) return null;
  return { value: next, caret: from + text.length };
}
