'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { confirmAction, notify } from '@/lib/notify';
import { save } from '@/lib/save';
import { fromRows, moved, toRows, without, type RoutineExercise, type RoutineRow } from '@/lib/workout/routine';
import { ExercisePicker } from './exercise_picker';

const icon = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent disabled:opacity-30';

/** Change a routine, or write a new one. */
export function RoutineEditor({ routine, onSaved, onClose }: {
  routine: { id: string; name: string; exercises: RoutineExercise[] } | null;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(routine?.name ?? '');
  const [rows, setRows] = useState<RoutineRow[]>(() => toRows(routine?.exercises ?? []));
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  const change = (next: RoutineRow[]) => {
    setRows(next);
    setChanged(true);
  };
  const set = (index: number, part: Partial<RoutineRow>) => change(rows.map((r, i) => (i === index ? { ...r, ...part } : r)));
  const close = async () => {
    if (changed && !(await confirmAction('Close without saving your changes?', { confirmLabel: 'Close', cancelLabel: 'Keep editing' }))) return;
    onClose();
  };
  const submit = async () => {
    setBusy(true);
    const body = { name: name.trim(), exercises: fromRows(rows) };
    const saved = routine
      ? await save(`/api/workout/templates/${routine.id}`, 'PUT', body)
      : await save('/api/workout/templates', 'POST', body);
    setBusy(false);
    if (!saved) return;
    notify(`${body.name} is saved.`, 'success');
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && void close()}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{routine ? 'Change the routine' : 'New routine'}</DialogTitle>
          <DialogDescription>Repetitions can be a number, a range like 8-12, or a time like 0:30.</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Input
            value={name}
            required
            maxLength={100}
            pattern=".*\S.*"
            placeholder="Name of the routine"
            aria-label="Name of the routine"
            onChange={(e) => { setName(e.target.value); setChanged(true); }}
            className="h-11 shrink-0 text-base"
          />
          <ol className="-mx-2 min-h-0 flex-1 divide-y overflow-y-auto px-2">
            {rows.map((row, i) => (
              <li key={row.key} className="py-3" aria-label={row.name}>
                <div className="flex items-center">
                  <p className="min-w-0 flex-1 font-medium">{row.name}</p>
                  <button type="button" className={icon} aria-label={`Move ${row.name} up`} disabled={i === 0} onClick={() => change(moved(rows, i, -1))}><ArrowUp className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={icon} aria-label={`Move ${row.name} down`} disabled={i === rows.length - 1} onClick={() => change(moved(rows, i, 1))}><ArrowDown className="h-4 w-4" aria-hidden /></button>
                  <button type="button" className={icon} aria-label={`Remove ${row.name}`} onClick={() => change(without(rows, i))}><Trash2 className="h-4 w-4" aria-hidden /></button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-xs text-muted-foreground">
                    Sets
                    <Input type="number" inputMode="numeric" min={1} max={20} required value={row.sets} onChange={(e) => set(i, { sets: e.target.value })} className="mt-1 h-11 text-base text-foreground" />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Repetitions
                    <Input required maxLength={40} value={row.dose} onChange={(e) => set(i, { dose: e.target.value })} className="mt-1 h-11 text-base text-foreground" />
                  </label>
                  <label className="text-xs text-muted-foreground">
                    Rest
                    <Input placeholder="None" maxLength={10} value={row.rest} onChange={(e) => set(i, { rest: e.target.value })} className="mt-1 h-11 text-base text-foreground" />
                  </label>
                </div>
                {i < rows.length - 1 && (
                  <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={row.joined} onChange={(e) => set(i, { joined: e.target.checked })} className="h-5 w-5 accent-brand-primary" />
                    Back to back with {rows[i + 1].name}
                  </label>
                )}
              </li>
            ))}
          </ol>
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => setAdding(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden />Add exercises
          </Button>
          <Button type="submit" className="h-12 shrink-0" disabled={busy || rows.length === 0}>{busy ? 'Saving…' : 'Save the routine'}</Button>
        </form>
        {adding && (
          <ExercisePicker
            title="Add exercises"
            onChoose={(chosen) => {
              change([...rows, ...toRows(chosen)]);
              setAdding(false);
            }}
            onClose={() => setAdding(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
