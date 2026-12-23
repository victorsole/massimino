'use client';

// Event 3, particle shapes: a hundred people made of grains (fx/grains.ts).

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Controls, Guess, VIEW, type EventProps } from '../controls';
import { grains, type Grains } from '../fx/grains';
import { inHundred, judgeGuess, type GuessRound } from '../rounds';

export function Crowd({ round, answered, onAnswer }: EventProps<GuessRound>) {
  const [guess, setGuess] = useState(0);
  const [plain, setPlain] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const show = useRef<Grains | null>(null);
  const lit = answered ? inHundred(round.value) : guess;

  useEffect(() => {
    // A canvas of its own for each start: a released one cannot be used again
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full touch-pan-y';
    holder.current!.append(canvas);
    show.current = grains(canvas);
    if (!show.current) setPlain(true);
    return () => {
      show.current?.destroy();
      canvas.remove();
    };
  }, []);

  return (
    <>
      <div className={VIEW}>
        <div ref={holder} aria-hidden="true" className={cn('absolute inset-0', plain && 'hidden')} />
        {plain && (
          <div aria-hidden="true" className="mx-auto grid h-full max-w-3xl grid-cols-10 place-items-center gap-1 px-4 sm:grid-cols-[repeat(20,minmax(0,1fr))]">
            {Array.from({ length: 100 }, (_, i) => (
              <span key={i} className={cn('h-6 w-3 rounded-full sm:h-12 sm:w-5', i < lit ? 'bg-amber-400' : 'bg-blue-400')} />
            ))}
          </div>
        )}
      </div>
      <Controls>
        <Guess
          label="Your number:"
          value={guess}
          say={(n) => `${n} in 100`}
          answered={Boolean(answered)}
          onChange={(n) => {
            setGuess(n);
            show.current?.light(n);
          }}
          onGive={() => {
            show.current?.reveal(inHundred(round.value));
            onAnswer({ medal: judgeGuess(round, guess), said: `You said ${guess} in 100.` });
          }}
        />
      </Controls>
    </>
  );
}
