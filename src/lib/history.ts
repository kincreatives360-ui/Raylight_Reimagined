import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';

enablePatches();

export interface HistoryEntry {
  label: string;
  timestamp: number;
  patches: Patch[];
  inversePatches: Patch[];
}

export interface ActiveTransaction {
  label: string;
  patches: Patch[];
  inversePatches: Patch[];
}

export interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  transaction: ActiveTransaction | null;
  maxEntries: number;
}

export function createHistoryState(maxEntries = 100): HistoryState {
  return { past: [], future: [], transaction: null, maxEntries };
}

export function mutateWithHistory<T>(
  state: T,
  history: HistoryState,
  label: string,
  recipe: (draft: Draft<T>) => void,
): { nextState: T; nextHistory: HistoryState } {
  const [nextState, patches, inversePatches] = produceWithPatches(state, recipe);
  if (patches.length === 0) {
    return { nextState: state, nextHistory: history };
  }

  if (history.transaction) {
    return {
      nextState,
      nextHistory: {
        ...history,
        transaction: {
          label: history.transaction.label,
          patches: [...history.transaction.patches, ...patches],
          inversePatches: [...inversePatches, ...history.transaction.inversePatches],
        },
      },
    };
  }

  const entry: HistoryEntry = { label, timestamp: Date.now(), patches, inversePatches };
  const past = [...history.past, entry].slice(-history.maxEntries);
  return {
    nextState,
    nextHistory: { ...history, past, future: [] },
  };
}

export function beginHistoryTransaction(history: HistoryState, label: string): HistoryState {
  if (history.transaction) return history;
  return { ...history, transaction: { label, patches: [], inversePatches: [] } };
}

export function commitHistoryTransaction(history: HistoryState): HistoryState {
  const tx = history.transaction;
  if (!tx) return history;
  if (tx.patches.length === 0) {
    return { ...history, transaction: null };
  }
  const entry: HistoryEntry = {
    label: tx.label,
    timestamp: Date.now(),
    patches: tx.patches,
    inversePatches: tx.inversePatches,
  };
  const past = [...history.past, entry].slice(-history.maxEntries);
  return { ...history, past, future: [], transaction: null };
}

export function abortHistoryTransaction<T>(
  state: T,
  history: HistoryState,
): { nextState: T; nextHistory: HistoryState } {
  const tx = history.transaction;
  if (!tx) return { nextState: state, nextHistory: history };
  const rolledBack = tx.inversePatches.length > 0 ? applyPatches(state as object, tx.inversePatches) as T : state;
  return {
    nextState: rolledBack,
    nextHistory: { ...history, transaction: null },
  };
}

export function undoHistory<T>(
  state: T,
  history: HistoryState,
): { nextState: T; nextHistory: HistoryState } {
  if (history.transaction) {
    return abortHistoryTransaction(state, history);
  }
  if (history.past.length === 0) return { nextState: state, nextHistory: history };
  const last = history.past[history.past.length - 1];
  const nextState = applyPatches(state as object, last.inversePatches) as T;
  return {
    nextState,
    nextHistory: {
      ...history,
      past: history.past.slice(0, -1),
      future: [last, ...history.future],
    },
  };
}

export function redoHistory<T>(
  state: T,
  history: HistoryState,
): { nextState: T; nextHistory: HistoryState } {
  if (history.transaction) return { nextState: state, nextHistory: history };
  if (history.future.length === 0) return { nextState: state, nextHistory: history };
  const [first, ...rest] = history.future;
  const nextState = applyPatches(state as object, first.patches) as T;
  return {
    nextState,
    nextHistory: {
      ...history,
      past: [...history.past, first].slice(-history.maxEntries),
      future: rest,
    },
  };
}
