/**
 * Column order for Advanced export: the selected list IS the header sequence of the file.
 */

/** Known keys only, first occurrence wins (keeps a saved template's own order). */
export function keepKnownKeys(keys = [], allKeys = []) {
  const known = new Set(allKeys);
  const seen = new Set();
  const out = [];
  for (const key of keys) {
    if (!known.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/**
 * New selection after ticking/unticking: columns that stay keep their position, removed ones drop
 * out, newly added ones go to the end in the default (schema) order.
 */
export function mergeSelection(current = [], nextKeys = [], allKeys = []) {
  const wanted = new Set(nextKeys);
  const kept = current.filter((key) => wanted.has(key));
  const keptSet = new Set(kept);
  const added = allKeys.filter((key) => wanted.has(key) && !keptSet.has(key));
  return [...kept, ...added];
}

/** Move one item from one position to another (both clamped). */
export function moveItem(list = [], from, to) {
  if (from === to || from < 0 || from >= list.length) return list;
  const target = Math.max(0, Math.min(list.length - 1, to));
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}

/** The default sequence for the current selection (schema order). */
export function defaultOrder(selected = [], allKeys = []) {
  const set = new Set(selected);
  return allKeys.filter((key) => set.has(key));
}

export function isDefaultOrder(selected = [], allKeys = []) {
  const def = defaultOrder(selected, allKeys);
  return def.length === selected.length && def.every((key, i) => key === selected[i]);
}
