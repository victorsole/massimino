'use client';

// Event 7, exploded view: a stack of weight plates that lifts apart. The area of a plate is its figure.

import { useId, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Choices, Controls, VIEW, type EventProps } from '../controls';
import { PALETTE } from '../palette';
import { called, judgePick, ranked, type PickRound } from '../rounds';

const COLOURS = [PALETTE.track, PALETTE.petrolLight, PALETTE.gold, '#3F8F7B', PALETTE.mist];
const THICK = 7;

export function Plates({ round, answered, onAnswer }: EventProps<PickRound>) {
  const id = useId();
  const [apart, setApart] = useState(18);
  const [chosen, setChosen] = useState<string>();
  const best = ranked(round.choices)[0].value;
  const n = round.choices.length;

  const choose = (iso: string) => {
    setChosen(iso);
    setApart(100);
    onAnswer({ medal: judgePick(round, iso), said: `You chose ${called(round.choices.find((c) => c.iso === iso)!.name)}.` });
  };

  return (
    <>
      <div className={cn(VIEW, '[--plate:min(46vw,27svh,240px)]')} style={{ '--lift': apart / 100 } as React.CSSProperties}>
        {round.choices.map((c, i) => {
          const up = (n - 1) / 2 - i;
          const size = Math.sqrt(c.value / best) * 100;
          // Distance between two plates: just stacked at 0, clearly apart at 1
          const height = `calc(${up} * (${THICK * 2.4}px + var(--lift) * var(--plate) * .3))`;
          return (
            <div key={c.iso} className="absolute inset-0" style={{ zIndex: n - i }}>
              <div className="absolute left-[34%] top-1/2 h-[--plate] w-[--plate] -translate-x-1/2 -translate-y-1/2 sm:left-[40%]" aria-hidden="true">
                <div
                  className="absolute inset-0 grid place-items-center transition-transform duration-300 ease-out [transform-style:preserve-3d] motion-reduce:transition-none"
                  style={{ transform: `rotateX(62deg) translateZ(${height})` }}
                >
                  {Array.from({ length: THICK }, (_, k) => (
                    <span
                      key={k}
                      className="absolute rounded-full"
                      style={{
                        width: `${size}%`,
                        height: `${size}%`,
                        transform: `translateZ(${k * 2}px)`,
                        background: k === THICK - 1 ? `radial-gradient(circle, ${PALETTE.night} 0 7%, ${PALETTE.silver} 7.5% 12%, ${COLOURS[i]} 12.5% 58%, rgb(0 0 0 / .28) 59% 61%, ${COLOURS[i]} 62%)` : `color-mix(in srgb, ${COLOURS[i]} 55%, black)`,
                        backgroundSize: '100% 100%',
                        opacity: chosen && answered && c.iso !== ranked(round.choices)[0].iso ? 0.8 : 1,
                      }}
                    />
                  ))}
                </div>
              </div>
              {/* Its name, on a line, at the height of the plate */}
              <div
                className="absolute left-[calc(34%+var(--plate)*.52)] right-3 top-1/2 flex items-center gap-2 transition-transform duration-300 ease-out motion-reduce:transition-none sm:left-[calc(40%+var(--plate)*.55)]"
                style={{ transform: `translateY(calc(-50% - ${height} * .883))`, opacity: apart > 45 ? 1 : 0 }}
                aria-hidden={apart <= 45}
              >
                <span className="h-0.5 w-4 shrink-0 bg-paper/60 sm:w-14" />
                <span className="min-w-0 text-xs font-semibold leading-tight sm:text-base">
                  {c.name}
                  {answered && <span className="block tabular-nums text-amber-400 sm:ml-2 sm:inline">{c.shown}</span>}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <Controls>
        <label htmlFor={id} className="flex w-full max-w-md items-center gap-3 text-sm">
          <span className="shrink-0">Lift the plates</span>
          <input id={id} type="range" min={0} max={100} value={apart} onChange={(e) => setApart(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-amber-400" />
        </label>
        <Choices round={round} answered={Boolean(answered)} chosen={chosen} onChoose={choose} />
      </Controls>
    </>
  );
}
