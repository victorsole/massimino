'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/core/utils/common';
import { notify } from '@/lib/notify';
import { volumeForDisplay } from '@/lib/units';
import { localDay } from '@/lib/workout/store';
import { useWorkout } from '../session/use_workout';
import { howLong, type PastWorkout } from './types';
import { TransferDialog } from './transfer_dialog';
import { WorkoutDialog } from './workout_dialog';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The days of a month in weeks from Monday; null outside the month. */
export function monthWeeks(year: number, month: number): (string | null)[] {
  const before = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(before).fill(null), ...Array.from({ length: days }, (_, i) => localDay(new Date(year, month, i + 1)))];
  return [...cells, ...Array((7 - (cells.length % 7)) % 7).fill(null)];
}

export function HistoryTab({ onToday }: { onToday: () => void }) {
  const now = useWorkout();
  const preference = now?.state.preference ?? 'kg';
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [workouts, setWorkouts] = useState<PastWorkout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  const cells = useMemo(() => monthWeeks(month.getFullYear(), month.getMonth()), [month]);
  const load = useCallback(async () => {
    const days = cells.filter((c): c is string => c !== null);
    const answer = await fetch(`/api/workout/sessions?from=${days[0]}&to=${days[days.length - 1]}`)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setFailed(!answer);
    setWorkouts(answer?.sessions ?? []);
  }, [cells]);
  useEffect(() => {
    setWorkouts(null);
    setDay(null);
    void load();
  }, [load]);

  const byDay = new Map<string, number>();
  workouts?.forEach((w) => byDay.set(w.date.slice(0, 10), (byDay.get(w.date.slice(0, 10)) ?? 0) + 1));
  const shown = (workouts ?? []).filter((w) => !day || w.date.startsWith(day));
  const today = localDay(new Date());
  const name = month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const chosen = workouts?.find((w) => w.id === open);

  const again = async (workout: PastWorkout) => {
    if (!now) return;
    if (now.state.workout) {
      notify('Finish the workout you are doing first.', 'info');
      return;
    }
    const todo = await now.store.again(workout.id);
    if (!todo?.length) {
      notify('This workout could not be opened. Please try again.', 'error');
      return;
    }
    now.store.start(todo, { title: workout.title });
    onToday();
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      <section aria-label="Calendar" className="rounded-card border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <Button variant="ghost" className="h-11 w-11 p-0" aria-label="Month before" onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" aria-hidden /></Button>
          <h2 className="font-semibold" aria-live="polite">{name}</h2>
          <Button variant="ghost" className="h-11 w-11 p-0" aria-label="Next month" onClick={() => move(1)}><ChevronRight className="h-5 w-5" aria-hidden /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((d) => <span key={d} className="text-xs text-muted-foreground">{d}</span>)}
          {cells.map((cell, i) => {
            if (!cell) return <span key={i} />;
            const count = byDay.get(cell) ?? 0;
            const number = Number(cell.slice(8));
            return count > 0 ? (
              <button
                key={cell}
                type="button"
                aria-pressed={day === cell}
                aria-label={`${number} ${name}: ${count} ${count === 1 ? 'workout' : 'workouts'}`}
                onClick={() => setDay(day === cell ? null : cell)}
                className={cn('flex h-11 items-center justify-center rounded-lg bg-brand-primary text-sm font-semibold text-white', day === cell && 'ring-2 ring-brand-primary ring-offset-2')}
              >
                {number}
              </button>
            ) : (
              <span key={cell} className={cn('flex h-11 items-center justify-center rounded-lg text-sm', cell === today && 'border border-brand-primary font-semibold')}>{number}</span>
            );
          })}
        </div>
        {day && <button type="button" className="mt-2 min-h-11 text-sm font-medium text-brand-primary underline underline-offset-2" onClick={() => setDay(null)}>Show the whole month</button>}
        <Button variant="outline" className="mt-3 h-11 w-full" onClick={() => setMoving(true)}>Import and export</Button>
      </section>

      <section aria-label="Workouts" className="space-y-3">
        {!workouts ? (
          <div className="h-40 animate-pulse rounded-card bg-muted" role="status" aria-label="Loading your workouts" />
        ) : failed ? (
          <div className="rounded-card border bg-card p-6 text-center">
            <p>Your workouts could not be loaded.</p>
            <Button className="mt-3 h-11" onClick={() => void load()}>Try again</Button>
          </div>
        ) : shown.length === 0 ? (
          <p className="rounded-card border border-dashed p-6 text-center text-muted-foreground">No workouts in {name}.</p>
        ) : (
          shown.map((w) => (
            <button key={w.id} type="button" onClick={() => setOpen(w.id)} className="block w-full rounded-card border bg-card p-4 text-left hover:border-brand-primary">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-semibold">{w.title || 'Workout'}</span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {new Date(w.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">
                {[
                  !w.isComplete && 'Not finished',
                  `${w.totalSets} ${w.totalSets === 1 ? 'set' : 'sets'}`,
                  w.totalVolume ? `${volumeForDisplay(w.totalVolume, preference).toLocaleString('en-GB')} ${preference}` : null,
                  howLong(w.duration),
                  w.coach?.name && `with ${w.coach.name}`,
                ].filter(Boolean).join(' · ')}
              </span>
            </button>
          ))
        )}
      </section>

      {moving && (
        <TransferDialog
          onImported={(latest) => {
            // Show the month they were added to; a new date also loads it again
            const [year, number] = latest.split('-').map(Number);
            setMonth(new Date(year, number - 1, 1));
          }}
          onClose={() => setMoving(false)}
        />
      )}
      {chosen && (
        <WorkoutDialog
          workout={chosen}
          preference={preference}
          onChanged={() => void load()}
          onAgain={() => { setOpen(null); void again(chosen); }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
