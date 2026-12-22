'use client';

import { useMemo, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { notify } from '@/lib/notify';
import { getWeightPreference } from '@/lib/units';
import { matchExercise, plainName } from '@/lib/workout/exercise_name';
import { formatClock, formatNumber } from '@/lib/workout/numbers';
import { readWorkouts, type MovedWorkout } from '@/lib/workout/transfer';
import { getLibrary } from '../session/exercise_picker';
import { Choices } from '../session/choices';

const PART = 20;
const day = (w: MovedWorkout) => new Date(`${w.start}Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const many = (n: number, one: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : `${one}s`}`;
type Done = { ids: string[]; already: number; latest: string };

/** Take your workouts with you, or bring them from another app. */
export function TransferDialog({ onImported, onClose }: { onImported: (latestDay: string) => void; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [unit, setUnit] = useState<'KG' | 'LB'>(getWeightPreference() === 'lbs' ? 'LB' : 'KG');
  const [library, setLibrary] = useState<{ name: string; equipment: string[] }[]>([]);
  const [sent, setSent] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const reading = useMemo(() => (text === null ? null : readWorkouts(text, unit)), [text, unit]);
  const found = reading && 'workouts' in reading ? reading : null;
  const sets = found?.workouts.reduce((sum, w) => sum + w.sets.length, 0) ?? 0;
  const own = useMemo(() => {
    if (!found || library.length === 0) return [];
    const byName = new Map(library.map((e) => [plainName(e.name), e]));
    const inFile = Array.from(new Set(found.workouts.flatMap((w) => w.sets.map((s) => s.exercise))));
    return inFile.filter((name) => !matchExercise(name, byName));
  }, [found, library]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 20_000_000) { notify('This file is too large. Choose the CSV file with your workouts.', 'error'); return; }
    setDone(null);
    setText(await file.text());
    setLibrary((await getLibrary()) ?? []);
  };

  const send = async () => {
    if (!found) return;
    const result: Done = { ids: [], already: 0, latest: found.workouts[found.workouts.length - 1].start.slice(0, 10) };
    for (let from = 0; from < found.workouts.length; from += PART) {
      setSent(from);
      const part = found.workouts.slice(from, from + PART).map((w) => ({
        // Without a zone this is read as the time where the person is
        ...w, start: new Date(`${w.start}:00`).toISOString(), day: w.start.slice(0, 10), sets: w.sets.slice(0, 300),
      }));
      const res = await fetch('/api/workout/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workouts: part }),
      }).catch(() => null);
      const answer = await res?.json().catch(() => null);
      if (!res?.ok) {
        setSent(null);
        notify(`${answer?.error?.message ?? 'The connection was lost.'} ${from > 0 ? `The first ${from} workouts are saved. Import the file again to add the rest.` : 'Nothing was imported.'}`, 'error');
        if (result.ids.length > 0) onImported(result.latest);
        return;
      }
      result.ids.push(...answer.data.added);
      result.already += answer.data.already;
    }
    setSent(null);
    setDone(result);
    if (result.ids.length > 0) onImported(result.latest);
  };

  const undo = async () => {
    if (!done) return;
    setSent(0);
    const res = await fetch('/api/workout/import', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: done.ids }),
    }).catch(() => null);
    setSent(null);
    if (!res?.ok) { notify('This could not be undone. Please try again.', 'error'); return; }
    onImported(done.latest);
    setDone(null);
    setText(null);
    notify('The import is undone.', 'success');
  };

  const sample = found?.workouts[found.workouts.length - 1];
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && sent === null && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import and export</DialogTitle>
          <DialogDescription>Your workouts are yours: take them with you, or bring them from another app.</DialogDescription>
        </DialogHeader>

        {done ? (
          <div className="space-y-3">
            <p role="status">
              <strong>{done.ids.length > 0 ? `${many(done.ids.length, 'workout')} added.` : 'Nothing new in this file.'}</strong>
              {done.already > 0 && ` ${many(done.already, 'workout')} ${done.already === 1 ? 'was' : 'were'} already here.`}
            </p>
            <div className="flex gap-2">
              <Button className="h-11 flex-1" onClick={onClose}>Done</Button>
              {done.ids.length > 0 && <Button variant="outline" className="h-11" disabled={sent !== null} onClick={() => void undo()}>{sent !== null ? 'Undoing…' : 'Undo the import'}</Button>}
            </div>
          </div>
        ) : found && sample ? (
          <div className="space-y-4">
            <p>
              <strong>{many(found.workouts.length, 'workout')}</strong> with {many(sets, 'set')}, from {day(found.workouts[0])} to {day(sample)}.
              {found.leftOut > 0 && ` ${many(found.leftOut, 'line')} without repetitions or time ${found.leftOut === 1 ? 'is' : 'are'} left out.`}
            </p>
            {found.unitUnknown && (
              <div>
                <p className="mb-2 text-sm font-medium">The file does not say it: are the weights in kilograms or pounds?</p>
                <Choices label="Unit of the weights" options={[{ value: 'KG', text: 'Kilograms' }, { value: 'LB', text: 'Pounds' }]} value={unit} onChoose={(u) => u && setUnit(u)} />
              </div>
            )}
            <div className="rounded-xl bg-muted p-3 text-sm">
              <p className="mb-1 font-medium">Does your last workout look right?</p>
              <p className="text-muted-foreground">{sample.title || 'Workout'}, {day(sample)}</p>
              <ul className="mt-1">
                {sample.sets.slice(0, 5).map((s, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{s.exercise}</span>
                    <span className="shrink-0 tabular-nums">{s.weight > 0 && `${formatNumber(s.weight, 2)} ${s.unit === 'LB' ? 'lbs' : 'kg'} × `}{s.seconds ? formatClock(s.seconds) : `${s.reps}${s.weight > 0 ? '' : ' reps'}`}</span>
                  </li>
                ))}
              </ul>
              {sample.sets.length > 5 && <p className="text-muted-foreground">and {many(sample.sets.length - 5, 'more set')}</p>}
            </div>
            {own.length > 0 && (
              <details className="text-sm">
                <summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-primary">{many(own.length, 'exercise')} will keep {own.length === 1 ? 'its' : 'their'} own name</summary>
                <p className="text-muted-foreground">They are not in our library, so they are saved as your own: {own.join(', ')}.</p>
              </details>
            )}
            {sent !== null && <progress className="w-full accent-brand-primary" max={found.workouts.length} value={sent} aria-label="Importing" />}
            <div className="flex gap-2">
              <Button className="h-11 flex-1" disabled={sent !== null} onClick={() => void send()}>{sent !== null ? `${sent} of ${found.workouts.length}…` : `Import ${many(found.workouts.length, 'workout')}`}</Button>
              <Button variant="outline" className="h-11" disabled={sent !== null} onClick={() => setText(null)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <section>
              <h3 className="font-semibold">Bring your workouts</h3>
              <p className="mb-3 text-sm text-muted-foreground">
                Export a CSV file from your other app or your spreadsheet and choose it here. You see what is in it before anything is saved.
              </p>
              {reading && 'problem' in reading && <p role="alert" className="mb-3 text-sm font-medium text-red-700">{reading.problem}</p>}
              <label className="flex h-11 cursor-pointer items-center justify-center rounded-field bg-brand-primary px-4 text-sm font-medium text-white focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 hover:bg-primary-hover">
                <Upload className="mr-2 h-4 w-4" aria-hidden />Choose a CSV file
                <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </section>
            <section>
              <h3 className="font-semibold">Take them with you</h3>
              <p className="mb-3 text-sm text-muted-foreground">Every set you logged, one per line. It opens in any spreadsheet, and here again.</p>
              <Button asChild variant="outline" className="h-11 w-full">
                <a href={`/api/workout/export?zone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`} download>
                  <Download className="mr-2 h-4 w-4" aria-hidden />Download my workouts
                </a>
              </Button>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
