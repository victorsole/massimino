'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, BookOpen, Disc3, Flame, Link2, MoreVertical, Plus, Repeat, Timer, Trash2, Unlink2 } from 'lucide-react';
import { FormGuideModal } from '@/components/workout-log/form_guide_modal';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/core/utils/common';
import { exerciseImageUrl, hideBrokenImage } from '@/lib/exercise-image';
import { confirmAction } from '@/lib/notify';
import type { WeightPreference } from '@/lib/units';
import { musclesOf } from '@/lib/workout/muscles';
import { formatClock, parseSeconds } from '@/lib/workout/numbers';
import { ghostOf, suggestion, type Block } from '@/lib/workout/plan';
import type { WorkoutStore } from '@/lib/workout/store';
import { rememberRest, restFor, startCountdown } from '@/lib/workout/timer';
import type { LastTime } from '@/services/workout/sets';
import { Choices } from './choices';
import { ExercisePicker } from './exercise_picker';
import { PlatesDialog } from './plates_dialog';
import { SetDetails } from './set_details';
import { SET_COLUMNS, SetRow } from './set_row';

const RESTS = [30, 60, 90, 120, 180, 240].map((value) => ({ value, text: formatClock(value) }));

interface Props {
  store: WorkoutStore;
  block: Block;
  place: { first: boolean; last: boolean };
  last: LastTime | undefined;
  preference: WeightPreference;
}

export function ExerciseCard({ store, block, place, last, preference }: Props) {
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<'swap' | 'plates' | 'guide' | 'rest' | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [rest, setRest] = useState(() => restFor(block.exerciseId, block.restSeconds));

  const next = suggestion(block, last, preference);
  const inLibrary = !block.exerciseId.startsWith('name:');
  const openIndex = block.rows.findIndex((r) => !r.done);
  const allDone = block.rows.length > 0 && openIndex < 0;
  const goal = block.doseText && !/^\d+$/.test(block.doseText) ? block.doseText : block.doseText && `${block.doseText} reps`;
  const facts = [
    block.section,
    goal && `Goal: ${goal}`,
    block.tempo && `Tempo ${block.tempo}${/^\d-?\d-?\d/.test(block.tempo) ? ' (down, hold, up)' : ''}`,
    `Rest ${formatClock(rest)}`,
  ].filter(Boolean).join(' · ');

  const item = (icon: React.ReactNode, text: string, act: () => void, more = '') => (
    <button
      type="button"
      onClick={() => { setMenu(false); act(); }}
      className={cn('flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none', more)}
    >
      {icon}{text}
    </button>
  );
  const icon = 'h-4 w-4 shrink-0';

  const remove = async () => {
    const done = block.rows.filter((r) => r.done).length;
    if (done > 0 && !(await confirmAction(`Remove ${block.name} and the ${done === 1 ? 'set' : `${done} sets`} you did?`, { confirmLabel: 'Remove' }))) return;
    store.removeExercise(block.key);
  };
  const startTimed = () => {
    const row = block.rows[openIndex];
    if (!row) return;
    const seconds = parseSeconds(row.time || ghostOf(block, openIndex, last, preference).time) ?? 30;
    startCountdown({ kind: 'work', seconds, label: `${block.name}, set ${openIndex + 1}`, setId: row.id });
  };

  return (
    <section
      id={`exercise-${block.key}`}
      aria-label={block.name}
      className={cn('scroll-mt-28 rounded-card border bg-card p-3 sm:p-4', block.superset && 'border-l-4 border-l-brand-primary', allDone && 'opacity-90')}
    >
      <header className="flex items-start gap-3">
        <button
          type="button"
          disabled={!inLibrary}
          onClick={() => setOpen('guide')}
          aria-label={`How to do ${block.name}`}
          className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted"
        >
          {block.image && <img src={exerciseImageUrl(block.image)} alt="" loading="lazy" onError={hideBrokenImage} className="h-full w-full object-cover" />}
        </button>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-snug">{block.name}</h3>
          <p className="text-xs text-muted-foreground">{block.superset && <strong>Superset {block.superset} · </strong>}{facts}</p>
        </div>
        <Popover open={menu} onOpenChange={setMenu}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`Options for ${block.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-accent">
              <MoreVertical className="h-5 w-5" aria-hidden />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="max-h-[70dvh] w-64 overflow-y-auto p-1.5">
            {item(<Flame className={icon} aria-hidden />, 'Add a warm-up set', () => store.addSet(block.key, 'warmup'))}
            {item(<Timer className={icon} aria-hidden />, 'Change the rest time', () => setOpen('rest'))}
            {item(<Repeat className={icon} aria-hidden />, 'Swap for another exercise', () => setOpen('swap'))}
            {!block.timed && item(<Disc3 className={icon} aria-hidden />, 'Plates on the bar', () => setOpen('plates'))}
            {inLibrary && item(<BookOpen className={icon} aria-hidden />, 'How to do it', () => setOpen('guide'))}
            {block.superset
              ? item(<Unlink2 className={icon} aria-hidden />, 'Take out of the superset', () => store.toggleSuperset(block.key))
              : !place.last && item(<Link2 className={icon} aria-hidden />, 'Superset with the next one', () => store.toggleSuperset(block.key))}
            {!block.rows.some((r) => r.done) && item(<Timer className={icon} aria-hidden />, block.timed ? 'Count repetitions' : 'Count time', () => store.setTimed(block.key, !block.timed))}
            {!place.first && item(<ArrowUp className={icon} aria-hidden />, 'Move up', () => store.move(block.key, -1))}
            {!place.last && item(<ArrowDown className={icon} aria-hidden />, 'Move down', () => store.move(block.key, 1))}
            {item(<Trash2 className={icon} aria-hidden />, 'Remove exercise', () => void remove(), 'text-red-700')}
          </PopoverContent>
        </Popover>
      </header>

      {open === 'rest' && (
        <div className="mt-3 rounded-xl bg-muted p-3">
          <p className="mb-2 text-sm font-semibold">Rest between sets of {block.name}</p>
          <Choices
            label="Rest time"
            options={RESTS}
            value={rest}
            onChoose={(seconds) => {
              if (!seconds) return;
              setRest(seconds);
              rememberRest(block.exerciseId, seconds);
              store.setRest(block.key, seconds);
              setOpen(null);
            }}
          />
        </div>
      )}

      {(next || block.notes || (last?.notes.length ?? 0) > 0) && (
        <div className="mt-3 space-y-1 text-sm">
          {next && openIndex >= 0 && <p className="text-brand-primary">{next.reason}</p>}
          {block.notes && <p className="text-muted-foreground">{block.notes}</p>}
          {last?.notes.map((note) => <p key={note} className="text-muted-foreground">Last time you wrote: “{note}”</p>)}
        </div>
      )}

      <div role="table" aria-label={`Sets of ${block.name}`} className="mt-3">
        <div role="row" className={cn(SET_COLUMNS, 'px-1 pb-1 text-xs font-medium text-muted-foreground')}>
          <span role="columnheader" className="text-center">Set</span>
          <span role="columnheader">Last time</span>
          <span role="columnheader" className="text-center">{preference}</span>
          <span role="columnheader" className="text-center">{block.timed ? 'Time' : 'Reps'}</span>
          <span role="columnheader" className="text-center">Done</span>
        </div>
        <div className="space-y-1">
          {block.rows.map((row, i) => (
            <SetRow key={row.id} store={store} block={block} index={i} last={last} preference={preference} onDetails={() => setDetails(row.id)} />
          ))}
        </div>
      </div>

      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => store.addSet(block.key)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-brand-primary hover:bg-accent">
          <Plus className="h-4 w-4" aria-hidden />Add set
        </button>
        {block.timed && openIndex >= 0 && (
          <button type="button" onClick={startTimed} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-accent text-sm font-semibold text-brand-primary">
            <Timer className="h-4 w-4" aria-hidden />Start the clock
          </button>
        )}
      </div>

      {details && <SetDetails store={store} block={block} rowId={details} onClose={() => setDetails(null)} />}
      {open === 'plates' && (
        <PlatesDialog
          weight={(() => {
            const i = Math.max(openIndex, 0);
            return block.rows[i]?.weight || (block.rows[i] ? ghostOf(block, i, last, preference).weight : '');
          })()}
          preference={preference}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'swap' && (
        <ExercisePicker
          title={`Instead of ${block.name}`}
          single
          startMuscle={musclesOf(block.muscles)[0] ?? null}
          onChoose={([exercise]) => { setOpen(null); store.swap(block.key, exercise); }}
          onClose={() => setOpen(null)}
        />
      )}
      {inLibrary && <FormGuideModal exerciseId={block.exerciseId} exerciseName={block.name} isOpen={open === 'guide'} onClose={() => setOpen(null)} />}
    </section>
  );
}
