'use client';

// Event 9, water: fill the pool to the right level (fx/water.ts).

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Controls, Guess, VIEW, type EventProps } from '../controls';
import { water, type Water } from '../fx/water';
import { inHundred, judgeGuess, type GuessRound } from '../rounds';

/** 100 on the wall stands a little under the edge of the picture */
const TOP = 0.92;

export function Pool({ round, answered, onAnswer }: EventProps<GuessRound>) {
  const [guess, setGuess] = useState(10);
  const [plain, setPlain] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const pool = useRef<Water | null>(null);
  const level = answered ? inHundred(round.value) : guess;

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full touch-pan-y';
    holder.current!.append(canvas);
    pool.current = water(canvas);
    if (!pool.current) setPlain(true);
    return () => {
      pool.current?.destroy();
      canvas.remove();
    };
  }, []);
  useEffect(() => pool.current?.level((level / 100) * TOP), [level]);

  return (
    <>
      <div className={cn(VIEW, 'bg-blue-100')} aria-hidden="true">
        <div ref={holder} className={cn('absolute inset-0', plain && 'hidden')} />
        {plain && <div className="absolute inset-x-0 bottom-0 bg-blue-500 transition-[height] motion-reduce:transition-none" style={{ height: `${level * TOP}%` }} />}
        {[0, 25, 50, 75, 100].map((n) => (
          <div key={n} className="pointer-events-none absolute left-3 flex translate-y-1/2 items-center gap-1.5 sm:left-6" style={{ bottom: `${Math.max(n * TOP, 3)}%` }}>
            <span className="min-w-[2.6rem] rounded-full bg-blue-950 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-paper sm:text-sm">{n}</span>
            <span className="h-0.5 w-5 bg-blue-950" />
          </div>
        ))}
        {answered && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-blue-950" style={{ bottom: `${guess * TOP}%` }}>
            <span className={cn('absolute right-3 rounded-full bg-paper px-2.5 py-0.5 text-xs font-bold text-petrol sm:right-6 sm:text-sm', guess > 85 ? 'top-1' : 'bottom-1')}>Your guess: {guess}</span>
          </div>
        )}
      </div>
      <Controls>
        <Guess
          label="Water level:"
          value={guess}
          say={(n) => `${n} in 100`}
          answered={Boolean(answered)}
          onChange={setGuess}
          onGive={() => onAnswer({ medal: judgeGuess(round, guess), said: `You said ${guess} in 100.` })}
        />
      </Controls>
    </>
  );
}
