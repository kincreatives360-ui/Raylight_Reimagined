type ScrollListener = (scrollTop: number, source: 'gutter' | 'tracks') => void;
const listeners = new Set<ScrollListener>();

/**
 * Zero-re-render vertical scroll synchronizer locking the Left Sidebar's Shot-level
 * TrackGutter to the Center Timeline's ShotTimelineView track lanes.
 */
export function emitTimelineScrollTop(scrollTop: number, source: 'gutter' | 'tracks'): void {
  for (const fn of listeners) fn(scrollTop, source);
}

export function subscribeTimelineScrollTop(fn: ScrollListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
