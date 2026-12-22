'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import { CommentsPanel } from '@/components/workout-log/WorkoutLogTable';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { confirmAction, notify } from '@/lib/notify';
import { save } from '@/lib/save';
import { volumeForDisplay, type WeightPreference } from '@/lib/units';
import { parseNumber, parseSeconds } from '@/lib/workout/numbers';
import { describeSet, withServer, type SavedSet } from '@/lib/workout/plan';
import { SaveRoutine } from '../session/save_routine';
import { EditSet } from './edit_set';
import { howLong, longDay, type PastWorkout } from './types';

type PastSet = SavedSet & { personalRecord: boolean; coachFeedback: string | null };

/** One workout of the past: what was done, with everything that can still be corrected. */
export function WorkoutDialog({ workout, preference, onChanged, onAgain, onClose }: {
  workout: PastWorkout;
  preference: WeightPreference;
  onChanged: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const [sets, setSets] = useState<PastSet[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [openSet, setOpenSet] = useState<string | null>(null);
  const [title, setTitle] = useState(workout.title ?? '');
  const [date, setDate] = useState(workout.date.slice(0, 10));
  const [minutes, setMinutes] = useState(workout.duration ? String(Math.max(1, Math.round(workout.duration / 60))) : '');
  const [note, setNote] = useState(workout.sessionNotes ?? '');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const answer = await fetch(`/api/workout/entries?sessionId=${encodeURIComponent(workout.id)}`)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setFailed(!answer);
    if (answer) setSets(answer.entries);
  }, [workout.id]);
  useEffect(() => void load(), [load]);

  const blocks = withServer(
    { id: workout.id, title: null, startedAt: 0, subscriptionId: null, blocks: [] }, sets ?? [], () => false, preference
  ).blocks;
  const byId = new Map((sets ?? []).map((s) => [s.id, s]));
  const facts = [
    `${workout.totalSets} ${workout.totalSets === 1 ? 'set' : 'sets'}`,
    workout.totalVolume ? `${volumeForDisplay(workout.totalVolume, preference).toLocaleString('en-GB')} ${preference}` : null,
    howLong(workout.duration),
    workout.experiencePoints ? `${workout.experiencePoints} XP` : null,
    workout.effortLevel ? `Effort ${workout.effortLevel} of 10` : null,
  ].filter(Boolean).join(' · ');
  const label = 'mb-1 block text-sm font-semibold';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{workout.title || 'Workout'}</DialogTitle>
          <DialogDescription>{longDay(workout.date)}{facts && ` · ${facts}`}</DialogDescription>
        </DialogHeader>

        {editing ? (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const length = parseNumber(minutes);
              setBusy(true);
              const ok = await save('/api/workout/sessions', 'PUT', {
                id: workout.id,
                title: title.trim() || null,
                sessionNotes: note.trim() || null,
                ...(date && date !== workout.date.slice(0, 10) && { date }),
                ...(length && { minutes: Math.round(length) }),
              });
              setBusy(false);
              if (!ok) return;
              setEditing(false);
              notify('Workout updated.', 'success');
              onChanged();
            }}
          >
            <div><label htmlFor="past-title" className={label}>Name</label><Input id="past-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className="h-11 text-base" /></div>
            <div className="flex gap-2">
              <div className="flex-1"><label htmlFor="past-date" className={label}>Day</label><Input id="past-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="h-11 text-base" /></div>
              <div className="w-28"><label htmlFor="past-minutes" className={label}>Minutes</label><Input id="past-minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="h-11 text-base" /></div>
            </div>
            <div><label htmlFor="past-note" className={label}>Note</label><Textarea id="past-note" value={note} maxLength={1000} rows={2} onChange={(e) => setNote(e.target.value)} className="text-base" /></div>
            <div className="flex gap-2">
              <Button type="submit" className="h-11" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
              <Button type="button" variant="outline" className="h-11" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        ) : workout.sessionNotes && <p className="rounded-xl bg-muted p-3">{workout.sessionNotes}</p>}

        {failed ? (
          <p>The sets could not be loaded. <button type="button" className="underline" onClick={() => void load()}>Try again</button></p>
        ) : !sets ? (
          <div className="h-32 animate-pulse rounded-xl bg-muted" role="status" aria-label="Loading the sets" />
        ) : blocks.length === 0 ? (
          <p className="text-muted-foreground">No sets were logged in this workout.</p>
        ) : (
          <ul className="space-y-4">
            {blocks.map((b) => (
              <li key={b.key}>
                <h3 className="font-semibold">{b.name}</h3>
                <ol className="mt-1 divide-y">
                  {b.rows.map((row, i) => {
                    const set = byId.get(row.id)!;
                    const more = [
                      set.isWarmup && 'Warm-up', set.actualRPE && `effort ${set.actualRPE}`, set.tempo && `tempo ${set.tempo}`, set.userComments,
                    ].filter(Boolean).join(', ');
                    return (
                      <li key={row.id}>
                        <button
                          type="button"
                          onClick={() => setOpenSet(openSet === row.id ? null : row.id)}
                          aria-expanded={openSet === row.id}
                          aria-label={`Set ${i + 1}, correct it`}
                          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-accent"
                        >
                          <span className="w-5 text-sm text-muted-foreground">{i + 1}</span>
                          <span className="font-medium tabular-nums">
                            {describeSet({ weight: parseNumber(set.weight) ?? 0, unit: set.unit, reps: set.reps, seconds: parseSeconds(set.duration) }, preference)}
                          </span>
                          {set.personalRecord && <span className="flex items-center gap-1 text-xs font-semibold text-amber-800"><Trophy className="h-4 w-4" aria-hidden />Record</span>}
                          <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">{more}</span>
                        </button>
                        {set.coachFeedback && <p className="mb-2 ml-9 rounded-lg bg-accent p-2 text-sm"><strong>Your coach:</strong> {set.coachFeedback}</p>}
                        {openSet === row.id && (
                          <EditSet set={set} number={i + 1} preference={preference} onClose={() => setOpenSet(null)} onSaved={() => { setOpenSet(null); void load(); onChanged(); }} />
                        )}
                      </li>
                    );
                  })}
                </ol>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2 border-t pt-4">
          {blocks.length > 0 && <Button className="h-11" onClick={onAgain}>Do it again</Button>}
          {!editing && <Button variant="outline" className="h-11" onClick={() => setEditing(true)}>Edit</Button>}
          {blocks.length > 0 && <SaveRoutine blocks={blocks} name={workout.title} onSaved={() => {}} />}
          <Button
            variant="ghost"
            className="h-11 text-red-700"
            onClick={async () => {
              if (!(await confirmAction('Delete this workout and its sets? This cannot be undone.', { confirmLabel: 'Delete' }))) return;
              if (!(await save(`/api/workout/sessions?id=${encodeURIComponent(workout.id)}`, 'DELETE'))) return;
              notify('Workout deleted.', 'success');
              onChanged();
              onClose();
            }}
          >
            Delete
          </Button>
        </div>
        {workout.coachId && (
          <Link href={`/athlete/session/${workout.id}`} className="flex min-h-11 items-center text-sm font-medium text-brand-primary underline underline-offset-2">
            Open the plan of {workout.coach?.name ?? 'your coach'}
          </Link>
        )}
        <section aria-label="Comments" className="border-t pt-4">
          <h3 className="mb-2 font-semibold">Comments</h3>
          <CommentsPanel commentable_type="SESSION" commentable_id={workout.id} />
        </section>
      </DialogContent>
    </Dialog>
  );
}
