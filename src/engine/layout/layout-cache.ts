import type { ResolvedFrameLayout } from '@/engine/layout/layout-types';

const MAX_CACHE_ENTRIES = 512;
const cache = new Map<string, ResolvedFrameLayout>();
let hits = 0;
let misses = 0;

/**
 * Runtime-only memoization cache for pure Auto Layout results.
 * Keyed by deterministic revision hash so repeated evaluations stay O(1) with zero jitter.
 */
export function getCachedLayout(key: string): ResolvedFrameLayout | undefined {
  const hit = cache.get(key);
  if (hit) {
    hits += 1;
    // Refresh recency for bounded LRU eviction
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  misses += 1;
  return undefined;
}

export function setCachedLayout(key: string, value: ResolvedFrameLayout): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

export function clearLayoutCache(): void {
  cache.clear();
  hits = 0;
  misses = 0;
}

export function getLayoutCacheStats(): { size: number; hits: number; misses: number } {
  return { size: cache.size, hits, misses };
}
