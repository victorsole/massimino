'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notify } from '@/lib/notify';
import { save } from '@/lib/save';
import type { Block } from '@/lib/workout/plan';

/** What a routine keeps of an exercise: how many sets, how many repetitions and how much rest. */
export function routineExercises(blocks: Block[]) {
  return blocks.map((b, i) => {
    const working = b.rows.filter((r) => r.kind !== 'warmup');
    const reps = working.map((r) => Number(r.reps)).filter((n) => n > 0);
    const [fewest, most] = [Math.min(...reps), Math.max(...reps)];
    return {
      exerciseId: b.exerciseId,
      order: i + 1,
      sets: Math.max(working.length, 1),
      reps: b.doseText || (b.timed ? working[0]?.time || '0:30' : reps.length ? (fewest === most ? String(most) : `${fewest}-${most}`) : '8-12'),
      ...(b.restSeconds && { restTime: `${b.restSeconds} sec` }),
      ...(b.superset && { isSuperset: true, supersetGroup: b.superset }),
    };
  });
}

/** Keep these exercises, to start them again with one tap. */
export function SaveRoutine({ blocks, name, onSaved }: { blocks: Block[]; name: string | null; onSaved: () => void }) {
  const [typing, setTyping] = useState(false);
  const [title, setTitle] = useState(name ?? '');
  const [busy, setBusy] = useState(false);

  if (!typing) return <Button variant="outline" className="h-11" onClick={() => setTyping(true)}>Save as a routine</Button>;
  return (
    <form
      className="flex w-full gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        setBusy(true);
        const saved = await save('/api/workout/templates', 'POST', { name: title.trim(), exercises: routineExercises(blocks) });
        setBusy(false);
        if (!saved) return;
        setTyping(false);
        notify(`${title.trim()} is saved in your routines.`, 'success');
        onSaved();
      }}
    >
      <Input autoFocus value={title} maxLength={100} placeholder="Name of the routine" aria-label="Name of the routine" onChange={(e) => setTitle(e.target.value)} className="h-11 text-base" />
      <Button type="submit" className="h-11" disabled={busy || !title.trim()}>{busy ? 'Saving…' : 'Save'}</Button>
    </form>
  );
}
