'use client';

// What the visitor presses. The effects are pictures; every answer can be given with these alone,
// so the game works with a keyboard, with a screen reader and without a graphics card.

import { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/core/utils/common';
import { ranked, type Medal, type PickRound, type Round } from './rounds';
import { MEDAL_COLOUR } from './palette';

export interface Answer {
  medal: Medal | null;
  /** What the visitor chose, for example "You said Spain." */
  said: string;
}
export interface EventProps<R extends Round = Round> {
  round: R;
  answered: Answer | null;
  onAnswer: (answer: Answer) => void;
}

export const VIEW = 'relative h-[46vh] h-[46svh] min-h-[320px] max-h-[560px] w-full overflow-hidden';

export function StageButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button className={cn('min-h-11 bg-paper px-6 text-petrol hover:bg-cream focus-visible:ring-paper focus-visible:ring-offset-blue-950', className)} {...props} />;
}

export function Controls({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 pb-6 pt-4 sm:px-6', className)}>{children}</div>;
}

/** One button for each country; after the answer each shows its figure, the best one marked */
export function Choices({ round, answered, chosen, onChoose, onPoint }: { round: PickRound; answered: boolean; chosen?: string; onChoose: (iso: string) => void; onPoint?: (iso: string) => void }) {
  const best = ranked(round.choices)[0].iso;
  return (
    <ul className="flex flex-wrap justify-center gap-2.5">
      {round.choices.map((c) => (
        <li key={c.iso}>
          <button
            type="button"
            disabled={answered}
            onClick={() => onChoose(c.iso)}
            onPointerEnter={() => onPoint?.(c.iso)}
            onFocus={() => onPoint?.(c.iso)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-medium text-paper transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-blue-950 sm:text-base',
              answered && c.iso === best ? 'border-paper bg-paper text-petrol' : chosen === c.iso ? 'border-paper bg-white/20' : 'border-paper/50',
              !answered && 'hover:bg-paper hover:text-petrol',
            )}
          >
            {answered && c.iso === best && <Check className="h-4 w-4" aria-label="Best" />}
            {c.name}
            {answered && <span className="tabular-nums">{c.shown}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A number from 0 to `max`, with a button to give it as the answer */
export function Guess({ label, value, max = 100, say, answered, onChange, onGive }: { label: string; value: number; max?: number; say: (n: number) => string; answered: boolean; onChange: (n: number) => void; onGive: () => void }) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  if (answered) return null;
  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3">
      <label htmlFor={id} className="text-sm text-paper sm:text-base">
        {label} <output htmlFor={id} className="font-display text-xl font-bold tabular-nums">{say(value)}</output>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        value={value}
        aria-valuetext={say(value)}
        onChange={(e) => {
          setTouched(true);
          onChange(Number(e.target.value));
        }}
        className="h-11 w-full cursor-pointer accent-amber-400"
      />
      <StageButton onClick={onGive} disabled={!touched}>
        {touched ? 'That is my guess' : 'Move the slider first'}
      </StageButton>
    </div>
  );
}

export function MedalMark({ medal, className }: { medal: Medal | null | undefined; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-6 w-6 shrink-0', className)} aria-hidden="true">
      {medal ? (
        <>
          <path d="M7 1h4l2.5 8h-4zM17 1h-4l-2.5 8h4z" fill={MEDAL_COLOUR[medal]} opacity=".65" />
          <circle cx="12" cy="15.5" r="7" fill={MEDAL_COLOUR[medal]} />
          <circle cx="12" cy="15.5" r="4.6" fill="none" stroke="#FFFDF8" strokeOpacity=".75" strokeWidth="1.3" />
        </>
      ) : (
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
      )}
    </svg>
  );
}
