'use client';

// Event 10, 3D scene: push the medals aside and count the gold ones (fx/medals.ts).

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Controls, Guess, MedalMark, VIEW, type EventProps } from '../controls';
import { medalScene, type MedalScene } from '../fx/medals';
import { judgeCount, type CountRound } from '../rounds';

export function Medals({ round, answered, onAnswer }: EventProps<CountRound>) {
  const { gold, silver, bronze } = round;
  const [guess, setGuess] = useState(0);
  const [plain, setPlain] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const show = useRef<MedalScene | null>(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full touch-pan-y';
    holder.current!.append(canvas);
    show.current = medalScene(canvas, { gold, silver, bronze });
    if (!show.current) setPlain(true);
    return () => {
      show.current?.destroy();
      canvas.remove();
    };
  }, [gold, silver, bronze]);

  return (
    <>
      <div className={VIEW}>
        <div ref={holder} aria-hidden="true" className={cn('absolute inset-0', plain && 'hidden')} />
        {plain && (
          <div aria-hidden="true" className="mx-auto flex h-full max-w-xl flex-wrap content-center justify-center gap-2 px-4">
            {Array.from({ length: gold + silver + bronze }, (_, i) => {
              // Mixed, so that they have to be counted
              const k = (i * 7) % (gold + silver + bronze);
              return <MedalMark key={i} medal={k < gold ? 'gold' : k < gold + silver ? 'silver' : 'bronze'} className="h-10 w-10" />;
            })}
          </div>
        )}
      </div>
      <Controls>
        <Guess
          label="Gold medals:"
          value={guess}
          max={30}
          say={String}
          answered={Boolean(answered)}
          onChange={setGuess}
          onGive={() => {
            show.current?.reveal();
            onAnswer({ medal: judgeCount(round, guess), said: `You counted ${guess}.` });
          }}
        />
      </Controls>
    </>
  );
}
