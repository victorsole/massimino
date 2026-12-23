'use client';

// Event 5, picture accordion: five cities, one of them always open.

import { useState } from 'react';
import Image from 'next/image';
import { cn } from '@/core/utils/common';
import { StageButton, type EventProps } from '../controls';
import { called, judgePick, ranked, type PickRound } from '../rounds';

const PICTURES: Record<string, { file: string; city: string; focus?: string }> = {
  NL: { file: 'amsterdam_canals', city: 'Amsterdam' },
  FR: { file: 'paris', city: 'Paris' },
  GR: { file: 'athens', city: 'Athens' },
  ES: { file: 'barcelona', city: 'Barcelona', focus: '62% 50%' },
  IT: { file: 'firenze', city: 'Florence' },
};

export function Postcards({ round, answered, onAnswer }: EventProps<PickRound>) {
  const [open, setOpen] = useState(round.choices[0].iso);
  const best = ranked(round.choices)[0];

  return (
    <ul className="flex h-[70vh] h-[70svh] max-h-[600px] min-h-[460px] flex-col gap-2.5 px-3 pb-6 sm:h-[52svh] sm:min-h-[380px] sm:flex-row sm:px-6">
      {round.choices.map((c) => {
        const picture = PICTURES[c.iso];
        const on = c.iso === open;
        return (
          <li
            key={c.iso}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(c.iso)}
            className={cn('relative isolate min-h-0 min-w-0 basis-0 overflow-hidden rounded-image transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none', on ? 'grow-[6]' : 'grow')}
          >
            <Image src={`/images/background/${picture.file}.jpg`} alt="" fill sizes="(max-width: 640px) 100vw, 640px" className="-z-10 object-cover" style={{ objectPosition: picture.focus }} />
            <span aria-hidden="true" className={cn('absolute inset-0 -z-10 transition-colors duration-300', on ? 'bg-gradient-to-t from-blue-950 via-blue-950/60 to-transparent' : 'bg-blue-950/65')} />
            {on ? (
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 p-4 sm:min-w-[15rem] sm:p-6">
                <p className="text-sm text-paper/90">{picture.city}</p>
                <p className="font-display text-2xl font-bold leading-tight sm:text-3xl">
                  {c.name}
                  {answered && <span className="ml-2 tabular-nums text-amber-400">{c.shown}</span>}
                </p>
                {answered ? (
                  <p className="text-sm">{c.iso === best.iso ? `First of the five: ${round.measure}.` : `${round.measure}.`}</p>
                ) : (
                  <StageButton onClick={() => onAnswer({ medal: judgePick(round, c.iso), said: `You chose ${called(c.name)}.` })}>Choose {c.name}</StageButton>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(c.iso)}
                onFocus={(e) => e.target.matches(':focus-visible') && setOpen(c.iso)}
                className="absolute inset-0 flex items-center px-4 text-left font-display text-base font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-paper sm:items-end sm:justify-center sm:px-0 sm:pb-6 sm:text-lg"
              >
                <span className="whitespace-nowrap sm:rotate-180 sm:[writing-mode:vertical-rl]">
                  {c.name}
                  {answered && <span className="ml-2 tabular-nums sm:ml-0 sm:mt-2"> {c.shown}</span>}
                </span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
