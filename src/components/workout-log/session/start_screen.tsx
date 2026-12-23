'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, Dumbbell, Moon, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { confirmAction, notify } from '@/lib/notify';
import { save } from '@/lib/save';
import { formatClock } from '@/lib/workout/numbers';
import type { Today, WorkoutStore } from '@/lib/workout/store';
import { RoutineEditor } from './routine_editor';

const card = 'rounded-card border bg-card p-4 sm:p-5';
const day = (text: string) => new Date(text).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

function Programme({ store, programme }: { store: WorkoutStore; programme: NonNullable<Today['programme']> }) {
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const place = `Week ${programme.week}, day ${programme.day}`;
  const skipTo = async (target: number) => {
    setBusy(true);
    if (await save(`/api/workout/programs/subscriptions/${programme.subscriptionId}/advance`, 'PATCH', { targetDay: target })) await store.load();
    setBusy(false);
  };

  if (programme.restDay) {
    return (
      <section className={card}>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Moon className="h-4 w-4" aria-hidden />{programme.name} · {place}</p>
        <h2 className="mt-1 text-xl font-semibold">Rest day</h2>
        <p className="mt-1 text-muted-foreground">Recover today{programme.nextDay ? `. Next: ${programme.nextDay.title}.` : '.'}</p>
        {programme.nextDay && (
          <Button variant="outline" className="mt-3 h-11" disabled={busy} onClick={() => void skipTo(programme.nextDay!.day)}>
            Skip the rest day
          </Button>
        )}
      </section>
    );
  }
  const shown = all ? programme.exercises : programme.exercises.slice(0, 5);
  const start = () => store.start(programme.exercises, { title: programme.title, subscriptionId: programme.subscriptionId });
  return (
    <section className={card} aria-label="Today’s workout">
      <p className="text-sm text-muted-foreground">{[programme.name, programme.athlete, place].filter(Boolean).join(' · ')}</p>
      <h2 className="mt-1 text-xl font-semibold">{programme.title}</h2>
      {programme.subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{programme.subtitle}</p>}
      <Button className="mt-4 h-12 w-full text-base" onClick={start}><Play className="mr-2 h-5 w-5" aria-hidden />Start workout</Button>
      {shown.length > 0 && (
        <ul className="mt-4 divide-y">
          {shown.map((e, i) => (
            <li key={i} className="py-2 text-sm">
              {e.section && e.section !== shown[i - 1]?.section && <p className="mb-1 text-xs font-semibold text-muted-foreground">{e.section}</p>}
              <span className="flex justify-between gap-3">
                <span className="min-w-0">{e.name}</span>
                <span className="max-w-[50%] shrink-0 text-right text-muted-foreground">{e.sets && e.dose ? `${e.sets} × ${e.dose}` : e.sets ? `${e.sets} ${Number(e.sets) === 1 ? 'set' : 'sets'}` : e.dose}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {programme.exercises.length > 5 && (
        <button type="button" className="min-h-11 text-sm font-medium text-brand-primary underline underline-offset-2" onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${programme.exercises.length} exercises`}
        </button>
      )}
    </section>
  );
}

export function StartScreen({ store, today, onTab }: { store: WorkoutStore; today: Today; onTab: (tab: 'programs' | 'history') => void }) {
  const [editing, setEditing] = useState<Today['routines'][number] | 'new' | null>(null);
  const isNew = !today.programme && today.routines.length === 0 && today.recent.length === 0;

  const again = async (session: Today['recent'][number]) => {
    const todo = await store.again(session.id);
    if (todo?.length) store.start(todo, { title: session.title });
    else notify('This workout could not be opened. Please try again.', 'error');
  };
  const removeRoutine = async (routine: Today['routines'][number]) => {
    if (!(await confirmAction(`Delete the routine ${routine.name}? Workouts you did with it stay in your history.`, { confirmLabel: 'Delete' }))) return;
    if (await save(`/api/workout/templates/${routine.id}`, 'DELETE')) await store.load();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {today.programme && <Programme store={store} programme={today.programme} />}

      <section className={card}>
        <h2 className="text-lg font-semibold">{today.programme ? 'Or train something else' : 'Start a workout'}</h2>
        {isNew && <p className="mt-1 text-muted-foreground">Add exercises as you go and tick each set. Next time you see what you did, and what to try.</p>}
        <Button variant={today.programme ? 'outline' : 'default'} className="mt-3 h-12 w-full" onClick={() => store.start([])}>
          <Dumbbell className="mr-2 h-5 w-5" aria-hidden />Start an empty workout
        </Button>
        {!today.programme && (
          <Button variant="outline" className="mt-2 h-12 w-full" onClick={() => onTab('programs')}>Follow a programme</Button>
        )}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Your routines</h2>
          <Button variant="outline" className="h-11" onClick={() => setEditing('new')}><Plus className="mr-2 h-4 w-4" aria-hidden />New routine</Button>
        </div>
        {today.routines.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">The workouts you repeat, one tap away. Write one here, or save one when you finish a workout.</p>
        ) : (
          <ul className="mt-2 divide-y">
            {today.routines.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{r.exercises.map((e) => e.name).join(', ')}</p>
                </div>
                <button type="button" aria-label={`Change ${r.name}`} onClick={() => setEditing(r)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent">
                  <Pencil className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" aria-label={`Delete ${r.name}`} onClick={() => void removeRoutine(r)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
                <Button className="h-11 shrink-0" aria-label={`Start ${r.name}`} onClick={() => store.start(r.exercises, { title: r.name })}>Start</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editing && (
        <RoutineEditor
          routine={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void store.load(); }}
        />
      )}

      {today.recent.length > 0 && (
        <section className={card}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Last workouts</h2>
            <Link href="/workout-log?tab=history" onClick={(e) => { e.preventDefault(); onTab('history'); }} className="flex min-h-11 items-center text-sm font-medium text-brand-primary underline underline-offset-2">
              See all
            </Link>
          </div>
          <ul className="divide-y">
            {today.recent.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.title || 'Workout'}</p>
                  <p className="text-sm text-muted-foreground">{day(s.date)} · {s.totalSets} {s.totalSets === 1 ? 'set' : 'sets'}{s.duration ? ` · ${formatClock(s.duration)}` : ''}</p>
                </div>
                <Button variant="outline" className="h-11 shrink-0" aria-label={`Do ${s.title || 'this workout'} again`} onClick={() => void again(s)}>Do it again</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link href="/dashboard/settings?tab=notifications" className="flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-brand-primary underline underline-offset-2">
        <Bell className="h-4 w-4" aria-hidden />Set a training reminder
      </Link>
    </div>
  );
}
