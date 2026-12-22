'use client';

import { useRef } from 'react';
import { Check, Trophy } from 'lucide-react';
import { cn } from '@/core/utils/common';
import { notify } from '@/lib/notify';
import type { WeightPreference } from '@/lib/units';
import { describeSet, ghostOf, KIND_TEXT, type Block, type Missing, type SetKind } from '@/lib/workout/plan';
import type { WorkoutStore } from '@/lib/workout/store';
import type { LastTime } from '@/services/workout/sets';
import { tickSet } from './use_workout';

export const SET_COLUMNS = 'grid grid-cols-[2.5rem_minmax(0,1fr)_4.75rem_4.25rem_2.75rem] items-center gap-2';

const SHORT: Partial<Record<SetKind, string>> = {
  warmup: 'W', drop: 'D', pyramid: 'P', reverse_pyramid: 'P', rest_pause: 'RP', cluster: 'C', emom: 'E', amrap: 'A',
};
const ASK: Record<Missing, string> = {
  weight: 'Enter the weight of this set.',
  reps: 'Enter how many repetitions you did.',
  time: 'Enter how long this set was, such as 0:45.',
};

interface Props {
  store: WorkoutStore;
  block: Block;
  index: number;
  last: LastTime | undefined;
  preference: WeightPreference;
  onDetails: () => void;
}

export function SetRow({ store, block, index, last, preference, onDetails }: Props) {
  const row = block.rows[index];
  const ghost = ghostOf(block, index, last, preference);
  const fields = useRef<Partial<Record<Missing, HTMLInputElement | null>>>({});
  const before = useRef({ weight: '', reps: '', time: '' });

  const place = block.rows.slice(0, index + 1).filter((r) => r.kind !== 'warmup').length;
  const name = row.kind === 'warmup' ? 'Warm-up' : `Set ${place}`;
  const lastSets = (last?.sets ?? []).filter((s) => s.warmup === (row.kind === 'warmup'));
  const lastPlace = row.kind === 'warmup' ? block.rows.slice(0, index).filter((r) => r.kind === 'warmup').length : place - 1;
  const lastSet = lastSets[lastPlace];

  const tick = () => {
    if (row.done) {
      store.untick(block.key, row.id);
      return;
    }
    const missing = tickSet(store, block.key, row.id);
    if (!missing) return;
    fields.current[missing]?.focus();
    notify(ASK[missing], 'info');
  };

  const field = (what: Missing, label: string, mode: 'decimal' | 'numeric' | 'text') => (
    <input
      ref={(el) => { fields.current[what] = el; }}
      value={row[what]}
      placeholder={ghost[what] || (what === 'time' ? '0:00' : '')}
      aria-label={`${name}, ${label}`}
      inputMode={mode}
      autoComplete="off"
      enterKeyHint={what === 'weight' ? 'next' : 'done'}
      onChange={(e) => store.type(block.key, row.id, { [what]: e.target.value })}
      onFocus={(e) => {
        before.current = { weight: row.weight, reps: row.reps, time: row.time };
        e.target.select();
      }}
      onBlur={() => {
        if (row[what] === before.current[what] || store.settle(block.key, row.id)) return;
        // A set that is done keeps its number when the new one cannot be read
        store.type(block.key, row.id, { [what]: before.current[what] });
        notify(ASK[what], 'info');
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (what === 'weight') fields.current[block.timed ? 'time' : 'reps']?.focus();
        else if (row.done) e.currentTarget.blur();
        else tick();
      }}
      className={cn(
        'h-11 w-full rounded-lg border border-input bg-background px-1 text-center text-base font-semibold tabular-nums',
        'placeholder:font-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        row.done && 'border-transparent bg-transparent'
      )}
    />
  );

  return (
    <div role="row" className={cn(SET_COLUMNS, 'rounded-lg px-1 py-1', row.done && 'bg-green-100/70')}>
      <span role="cell">
        <button
          type="button"
          onClick={onDetails}
          aria-label={`${name}: ${KIND_TEXT[row.kind].toLowerCase()}, effort, form and note`}
          className={cn(
            'relative flex h-11 w-10 items-center justify-center rounded-lg text-sm font-semibold hover:bg-accent',
            row.kind === 'normal' ? 'text-foreground' : 'text-amber-800'
          )}
        >
          {SHORT[row.kind] ?? place}
          {(row.rpe || row.form || row.note || row.tempo) && (
            <span className="absolute right-1 top-1.5 h-1.5 w-1.5 rounded-full bg-brand-primary" aria-hidden />
          )}
        </button>
      </span>
      <span role="cell" className="min-w-0 text-xs text-muted-foreground">
        {row.record ? (
          <span className="flex items-center gap-1 font-semibold text-amber-800"><Trophy className="h-4 w-4 shrink-0" aria-hidden />Record</span>
        ) : lastSet ? describeSet(lastSet, preference) : <span aria-label="nothing before">–</span>}
      </span>
      <span role="cell">{field('weight', preference === 'lbs' ? 'pounds' : 'kilograms', 'decimal')}</span>
      <span role="cell">{block.timed ? field('time', 'minutes and seconds', 'text') : field('reps', 'repetitions', 'numeric')}</span>
      <span role="cell">
        <button
          type="button"
          onClick={tick}
          aria-pressed={row.done}
          aria-label={row.done ? `${name} is done. Undo` : `${name} done`}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-lg border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            row.done ? 'border-green-700 bg-green-700 text-white' : 'border-input bg-background text-muted-foreground hover:border-green-700 hover:text-green-700'
          )}
        >
          <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
        </button>
      </span>
    </div>
  );
}
