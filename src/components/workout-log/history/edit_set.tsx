'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notify } from '@/lib/notify';
import { save } from '@/lib/save';
import { fromKg, storedUnit, toKg, type WeightPreference } from '@/lib/units';
import { formatClock, formatNumber, parseNumber, parseSeconds } from '@/lib/workout/numbers';
import type { SavedSet } from '@/lib/workout/plan';

/** Correct a set of a past workout. */
export function EditSet({ set, number, preference, onSaved, onClose }: {
  set: SavedSet; number: number; preference: WeightPreference; onSaved: () => void; onClose: () => void;
}) {
  const seconds = parseSeconds(set.duration);
  const [weight, setWeight] = useState(formatNumber(fromKg(toKg(parseNumber(set.weight) ?? 0, set.unit), preference), 2));
  const [amount, setAmount] = useState(seconds ? formatClock(seconds) : String(set.reps));
  const [busy, setBusy] = useState(false);
  const url = `/api/workout/entries/${set.id}`;

  const run = async (change: Promise<boolean>) => {
    setBusy(true);
    const ok = await change;
    setBusy(false);
    if (ok) onSaved();
  };
  const label = 'mb-1 block text-xs font-medium text-muted-foreground';

  return (
    <form
      className="mt-2 rounded-xl bg-muted p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const kilos = parseNumber(weight || '0');
        const time = parseSeconds(amount);
        const reps = parseNumber(amount);
        if (kilos === null || (seconds ? !time : !reps || !Number.isInteger(reps))) {
          notify(seconds ? 'Enter a weight and a time such as 0:45.' : 'Enter a weight and a whole number of repetitions.', 'info');
          return;
        }
        void run(save(url, 'PUT', { weight: formatNumber(kilos, 2), unit: storedUnit(preference), ...(seconds ? { seconds: time } : { reps }) }));
      }}
    >
      <p className="mb-2 text-sm font-semibold">Set {number}</p>
      <div className="flex gap-2">
        <div className="flex-1">
          <label htmlFor={`w-${set.id}`} className={label}>Weight ({preference})</label>
          <Input id={`w-${set.id}`} value={weight} inputMode="decimal" onChange={(e) => setWeight(e.target.value)} className="h-11 text-base" />
        </div>
        <div className="flex-1">
          <label htmlFor={`a-${set.id}`} className={label}>{seconds ? 'Time' : 'Repetitions'}</label>
          <Input id={`a-${set.id}`} value={amount} inputMode={seconds ? 'text' : 'numeric'} onChange={(e) => setAmount(e.target.value)} className="h-11 text-base" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        <Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="ghost" className="h-11 text-red-700" disabled={busy} onClick={() => void run(save(url, 'DELETE'))}>Delete set</Button>
      </div>
    </form>
  );
}
