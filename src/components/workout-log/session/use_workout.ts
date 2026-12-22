'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useUserId } from '@/components/workout-log/use_user_id';
import { notify } from '@/lib/notify';
import { RECORD_TEXT } from '@/lib/workout/records';
import { workoutStore, type State, type WorkoutStore } from '@/lib/workout/store';
import { restFor, startCountdown, stopCountdown } from '@/lib/workout/timer';
import type { Missing } from '@/lib/workout/plan';

const nothing = () => () => {};
const none = () => null;

/** The store of the signed-in person, or null while that is not known yet. */
export function useWorkout(): { store: WorkoutStore; state: State } | null {
  const userId = useUserId();
  const store = useMemo(
    () => (userId && typeof window !== 'undefined' ? workoutStore(userId, (message) => notify(message, 'error')) : null),
    [userId]
  );
  const state = useSyncExternalStore<State | null>(store?.subscribe ?? nothing, store?.get ?? none, none);

  useEffect(() => {
    if (!store) return;
    void store.load();
    // Back from another app or another device
    const look = () => document.visibilityState === 'visible' && void store.load();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [store]);

  return store && state ? { store, state } : null;
}

/** Tick a set, say so when it is a record, and start the rest. Returns the field that is missing, if any. */
export function tickSet(store: WorkoutStore, key: string, rowId: string): Missing | null {
  const block = store.get().workout?.blocks.find((b) => b.key === key);
  if (!block) return null;
  const seconds = restFor(block.exerciseId, block.restSeconds);
  const result = store.tick(key, rowId, seconds);
  if (!result) return null;
  if (!result.done) return result.missing;

  if (result.record) notify(RECORD_TEXT[result.record], 'success');
  const next = store.next(key, rowId);
  const warmup = block.rows.find((r) => r.id === rowId)?.kind === 'warmup';
  if (!next) stopCountdown();
  else if (next.rest && !warmup) {
    startCountdown({ kind: 'rest', seconds, label: `Next: ${next.block.name}, set ${next.number}` });
  }
  if (next && next.block.key !== key) {
    document.getElementById(`exercise-${next.block.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  return null;
}
