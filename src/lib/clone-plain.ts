import { current, isDraft } from 'immer';

function unwrapDrafts<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (isDraft(value)) return current(value);
  if (Array.isArray(value)) {
    let changed = false;
    const mapped = value.map((item) => {
      const next = unwrapDrafts(item);
      if (next !== item) changed = true;
      return next;
    });
    return (changed ? mapped : value) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === null) {
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const next = unwrapDrafts(v);
      if (next !== v) changed = true;
      out[k] = next;
    }
    return (changed ? out : value) as unknown as T;
  }
  return value;
}

/**
 * Deep-clones both plain objects and Immer draft proxies safely.
 * Calling native `structuredClone()` directly on an Immer draft throws `DataCloneError`.
 */
export function clonePlain<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  return structuredClone(unwrapDrafts(value));
}
