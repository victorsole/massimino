'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { KIND_TEXT, type Block, type SetKind } from '@/lib/workout/plan';
import type { WorkoutStore } from '@/lib/workout/store';
import { Choices } from './choices';

const EFFORT: Record<number, string> = {
  1: 'Very easy', 2: 'Very easy', 3: 'Easy', 4: 'Easy', 5: 'Moderate: many repetitions left', 6: 'About 4 repetitions left',
  7: 'About 3 repetitions left', 8: 'About 2 repetitions left', 9: 'One repetition left', 10: 'Nothing left',
};
const FORM = ['Poor', 'Fair', 'Good', 'Very good', 'Perfect'];
const oneTo = (n: number) => Array.from({ length: n }, (_, i) => ({ value: i + 1, text: String(i + 1) }));

/** Everything about one set that is not needed every time. */
export function SetDetails({ store, block, rowId, onClose }: { store: WorkoutStore; block: Block; rowId: string; onClose: () => void }) {
  const row = block.rows.find((r) => r.id === rowId);
  const [tempo, setTempo] = useState(row?.tempo ?? '');
  const [note, setNote] = useState(row?.note ?? '');
  if (!row) return null;

  const save = (details: Parameters<WorkoutStore['setDetails']>[2]) => store.setDetails(block.key, rowId, details);
  const close = () => {
    const typed = { tempo: tempo.trim() || null, note: note.trim() || null };
    if (typed.tempo !== row.tempo || typed.note !== row.note) save(typed);
    onClose();
  };
  const heading = 'mb-2 text-sm font-semibold';

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Set {block.rows.indexOf(row) + 1} of {block.name}</DialogTitle>
          <DialogDescription>All of this is optional.</DialogDescription>
        </DialogHeader>
        <div>
          <label htmlFor="set-kind" className={`block ${heading}`}>Type of set</label>
          <select
            id="set-kind"
            value={row.kind}
            onChange={(e) => save({ kind: e.target.value as SetKind })}
            className="h-11 w-full rounded-field border border-input bg-background px-3 text-base"
          >
            {(Object.keys(KIND_TEXT) as SetKind[]).map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
          </select>
        </div>
        <div>
          <p className={heading}>Effort</p>
          <Choices label="Effort from 1 to 10" options={oneTo(10)} value={row.rpe} onChoose={(rpe) => save({ rpe })} clearable />
          <p className="mt-1.5 min-h-5 text-sm text-muted-foreground" aria-live="polite">{row.rpe ? EFFORT[row.rpe] : ''}</p>
        </div>
        <div>
          <p className={heading}>Form</p>
          <Choices label="Form from 1 to 5" options={oneTo(5)} value={row.form} onChoose={(form) => save({ form })} clearable />
          <p className="mt-1.5 min-h-5 text-sm text-muted-foreground" aria-live="polite">{row.form ? FORM[row.form - 1] : ''}</p>
        </div>
        <div>
          <label htmlFor="set-tempo" className={`block ${heading}`}>Tempo</label>
          <Input id="set-tempo" value={tempo} maxLength={20} placeholder="3-1-1-0: down, pause, up, pause" onChange={(e) => setTempo(e.target.value)} className="h-11 text-base" />
        </div>
        <div>
          <label htmlFor="set-note" className={`block ${heading}`}>Note</label>
          <Textarea id="set-note" value={note} maxLength={500} rows={2} placeholder="You see it again next time" onChange={(e) => setNote(e.target.value)} className="text-base" />
        </div>
        <div className="flex justify-between gap-2">
          <Button
            variant="ghost"
            className="h-11 text-red-700"
            onClick={() => {
              store.removeSet(block.key, rowId);
              onClose();
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" aria-hidden />Delete set
          </Button>
          <Button className="h-11" onClick={close}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
