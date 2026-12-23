'use client';

// Event 6, curved carousel: find the country behind the clues (fx/wheel.ts).

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/core/utils/common';
import { Controls, StageButton, VIEW, type EventProps } from '../controls';
import { countryCard } from '../fx/country_card';
import { wheel, type Wheel } from '../fx/wheel';
import { called, judgeMystery, type MysteryRound } from '../rounds';

export function Mystery({ round, answered, onAnswer }: EventProps<MysteryRound>) {
  const { choices, clues, target } = round;
  const n = choices.length;
  const [at, setAt] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [plain, setPlain] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const show = useRef<Wheel | null>(null);
  const clue = Math.min(wrong.length + 1, clues.length);
  const now = choices[at];

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing';
    holder.current!.append(canvas);
    show.current = wheel(
      canvas,
      choices.map((c, i) => countryCard(c.iso, i)),
      setAt,
    );
    if (!show.current) setPlain(true);
    return () => {
      show.current?.destroy();
      canvas.remove();
    };
  }, [choices]);

  const turn = (to: number) => {
    const index = (to + n) % n;
    setAt(index);
    show.current?.go(index);
  };
  const give = () => {
    if (now.iso === target) return onAnswer({ medal: judgeMystery(true, clue), said: clue === 1 ? 'You needed one clue.' : `You needed ${clue} clues.` });
    const tried = [...wrong, now.iso];
    setWrong(tried);
    if (tried.length === clues.length) {
      turn(choices.findIndex((c) => c.iso === target));
      onAnswer({ medal: null, said: 'You used all three clues.' });
    }
  };

  return (
    <>
      <ol className="mx-auto min-h-[7.5rem] max-w-xl space-y-1 sm:min-h-[5.25rem] px-4 text-center text-sm sm:text-base" aria-live="polite">
        {clues.slice(0, answered ? clues.length : clue).map((text, i) => (
          <li key={i}>
            <span className="font-semibold text-amber-400">Clue {i + 1}:</span> {text}
          </li>
        ))}
      </ol>
      <div
        role="group"
        aria-label="Wheel of countries. Use the left and right arrow keys."
        tabIndex={0}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!step) return;
          e.preventDefault();
          turn(at + step);
        }}
        className={cn(VIEW, 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-paper', plain && 'h-0 h-[0px] min-h-0')}
      >
        <div ref={holder} aria-hidden="true" className="absolute inset-0" />
      </div>
      <Controls>
        <div className="flex w-full max-w-md items-center justify-between gap-3">
          <StageButton size="icon" className="h-11 w-11 px-0" aria-label="Previous country" onClick={() => turn(at - 1)}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </StageButton>
          <p className="font-display text-xl font-bold sm:text-2xl" aria-live="polite">
            {now.name}
          </p>
          <StageButton size="icon" className="h-11 w-11 px-0" aria-label="Next country" onClick={() => turn(at + 1)}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </StageButton>
        </div>
        {!answered && (
          <StageButton onClick={give} disabled={wrong.includes(now.iso)}>
            {wrong.includes(now.iso) ? `It is not ${called(now.name)}` : `It is ${called(now.name)}`}
          </StageButton>
        )}
      </Controls>
    </>
  );
}
