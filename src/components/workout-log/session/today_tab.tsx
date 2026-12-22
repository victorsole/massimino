'use client';

import { Button } from '@/components/ui/button';
import { RunningWorkout } from './running_workout';
import { StartScreen } from './start_screen';
import { Summary } from './summary';
import { useWorkout } from './use_workout';

/** The Today tab: start a workout, do it, and see what you did. */
export function TodayTab({ onTab, children }: { onTab: (tab: 'programs' | 'history') => void; children?: React.ReactNode }) {
  const now = useWorkout();
  if (!now || (!now.state.ready && !now.state.workout && !now.state.today)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" role="status" aria-label="Loading your workout">
        <div className="h-56 animate-pulse rounded-card bg-muted" />
        <div className="h-36 animate-pulse rounded-card bg-muted" />
      </div>
    );
  }
  const { store, state } = now;
  if (state.workout) return <RunningWorkout key={state.workout.id} store={store} state={state} workout={state.workout} />;
  return (
    <div className="space-y-4">
      {state.finished && <Summary store={store} finished={state.finished} onHistory={() => { store.closeSummary(); onTab('history'); }} />}
      {state.today ? (
        <StartScreen store={store} today={state.today} onTab={onTab} />
      ) : (
        <div className="mx-auto max-w-3xl rounded-card border bg-card p-6 text-center">
          <p>We could not load your programme. You can still train, and it will be saved later.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="outline" className="h-11" onClick={() => void store.load()}>Try again</Button>
            <Button className="h-11" onClick={() => store.start([])}>Start an empty workout</Button>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
