'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CloudOff, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/lib/notify';
import { formatClock } from '@/lib/workout/numbers';
import type { State, WorkoutStore } from '@/lib/workout/store';
import { stopCountdown } from '@/lib/workout/timer';
import type { Workout } from '@/lib/workout/plan';
import { ExerciseCard } from './exercise_card';
import { ExercisePicker } from './exercise_picker';
import { FinishDialog } from './finish_dialog';

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="tabular-nums">{formatClock((now - since) / 1000)}</span>;
}

/** The phone stays awake while this is on the screen, so nobody unlocks it before every set. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      const got = await navigator.wakeLock?.request('screen').catch(() => null);
      if (gone) void got?.release();
      else lock = got ?? null;
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, []);
}

/** Tells the person when sets are only on this device. Silent while they are simply being sent. */
function Waiting({ store }: { store: WorkoutStore }) {
  const waiting = useSyncExternalStore(store.outbox.subscribe, store.outbox.waiting, () => 0);
  const stuck = useSyncExternalStore(store.outbox.subscribe, store.outbox.stuck, () => false);
  if (!stuck || waiting === 0) return null;
  return (
    <p role="status" className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      <CloudOff className="h-4 w-4 shrink-0" aria-hidden />
      No connection. Your sets are safe on this device and will be sent as soon as there is one.
    </p>
  );
}

export function RunningWorkout({ store, state, workout }: { store: WorkoutStore; state: State; workout: Workout }) {
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [title, setTitle] = useState(workout.title ?? '');
  useEffect(() => setTitle(workout.title ?? ''), [workout.title]);
  useAwake();

  const leftOpen = Date.now() - workout.startedAt > 8 * 60 * 60 * 1000;
  const rows = workout.blocks.flatMap((b) => b.rows);
  const done = rows.filter((r) => r.done).length;

  const discard = async () => {
    if (done > 0 && !(await confirmAction('Discard this workout? The sets you ticked will be deleted. This cannot be undone.', { confirmLabel: 'Discard' }))) return;
    stopCountdown();
    store.discard();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-3 pb-24">
      <div className="rounded-card bg-brand-primary p-4 text-white">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <input
              value={title}
              maxLength={100}
              placeholder="Name this workout"
              aria-label="Name of this workout"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => store.rename(title)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-full truncate rounded bg-transparent text-lg font-semibold text-white placeholder:text-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            />
            <p className="text-sm text-white/90">{!leftOpen && <><Elapsed since={workout.startedAt} /> · </>}{done} of {rows.length} {rows.length === 1 ? 'set' : 'sets'}</p>
          </div>
          <Button onClick={() => setFinishing(true)} className="h-11 bg-white text-brand-primary hover:bg-white/90">Finish</Button>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden>
          <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
        </div>
      </div>

      <Waiting store={store} />
      {leftOpen && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          You left this workout open on {new Date(workout.startedAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}. Finish it to keep it, or discard it to start a new one.
        </p>
      )}
      {workout.coached && (
        <Link href={`/athlete/session/${workout.id}`} className="flex min-h-11 items-center justify-center rounded-xl bg-accent px-3 text-sm font-semibold text-brand-primary">
          Your coach planned this session. Open the plan
        </Link>
      )}

      {workout.blocks.length === 0 && (
        <p className="rounded-card border border-dashed p-6 text-center text-muted-foreground">Add your first exercise to begin.</p>
      )}
      {workout.blocks.map((block, i) => (
        <ExerciseCard
          key={block.key}
          store={store}
          block={block}
          place={{ first: i === 0, last: i === workout.blocks.length - 1 }}
          last={state.last[block.exerciseId]}
          preference={state.preference}
        />
      ))}

      <Button variant="outline" className="h-12 w-full" onClick={() => setAdding(true)}>
        <Plus className="mr-2 h-5 w-5" aria-hidden />Add exercises
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" className="min-h-11 px-2 text-muted-foreground underline underline-offset-2" onClick={() => store.setPreference(state.preference === 'kg' ? 'lbs' : 'kg')}>
          Use {state.preference === 'kg' ? 'pounds' : 'kilograms'}
        </button>
        <button type="button" className="min-h-11 px-2 text-red-700 underline underline-offset-2" onClick={() => void discard()}>Discard workout</button>
      </div>

      {adding && (
        <ExercisePicker
          title="Add exercises"
          onChoose={(exercises) => { setAdding(false); store.addExercises(exercises); }}
          onClose={() => setAdding(false)}
        />
      )}
      {finishing && <FinishDialog store={store} workout={workout} preference={state.preference} onClose={() => setFinishing(false)} />}
    </div>
  );
}
