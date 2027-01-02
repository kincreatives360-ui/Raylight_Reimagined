import type { ResolvedFrameLayout } from '@/engine/layout/layout-types';

const MAX_CACHE_ENTRIES = 512;
const cache = new Map<string, ResolvedFrameLayout>();
let hits = 0;
let misses = 0;

function cloneResolvedLayout(layout: ResolvedFrameLayout): ResolvedFrameLayout {
  return {
    width: layout.width,
    height: layout.height,
    children: layout.children.map((c) => ({
      ...c,
      ...(c.nested ? { nested: cloneResolvedLayout(c.nested) } : {}),
    })),
  };
}

/**
 * Runtime-only memoization cache for pure Auto Layout results.
 * Keyed by deterministic revision hash so repeated evaluations stay O(1) with zero jitter.
 * Returns defensive clones so callers cannot poison cached entries.
 */
export function getCachedLayout(key: string): ResolvedFrameLayout | undefined {
  const hit = cache.get(key);
  if (hit) {
    hits += 1;
    // Refresh recency for bounded LRU eviction
    cache.delete(key);
    cache.set(key, hit);
    return cloneResolvedLayout(hit);
  }
  misses += 1;
  return undefined;
}

export function setCachedLayout(key: string, value: ResolvedFrameLayout): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, cloneResolvedLayout(value));
}

export function clearLayoutCache(): void {
  cache.clear();
  hits = 0;
  misses = 0;
}

export function getLayoutCacheStats(): { size: number; hits: number; misses: number } {
  return { size: cache.size, hits, misses };
}
