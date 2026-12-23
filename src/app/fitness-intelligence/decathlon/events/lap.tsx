'use client';

// Event 8, playable navigation: run round the track to the country you choose (fx/lap.ts).
// The keys and the finger belong to the runner only between "Run" and "Stop", so the page always scrolls.

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Choices, Controls, StageButton, VIEW, type EventProps } from '../controls';
import { countryCard } from '../fx/country_card';
import { lap, type Lap as Track } from '../fx/lap';
import { called, judgePick, type PickRound } from '../rounds';

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };

export function Lap({ round, answered, onAnswer }: EventProps<PickRound>) {
  const { choices } = round;
  const [here, setHere] = useState(-1);
  const [asked, setAsked] = useState(-1);
  const [running, setRunning] = useState(false);
  const [plain, setPlain] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const track = useRef<Track | null>(null);
  const at = plain ? asked : here;
  const now = choices[at];

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full';
    holder.current!.append(canvas);
    track.current = lap(
      canvas,
      choices.map((c) => c.name),
      choices.map((c, i) => countryCard(c.iso, i)),
      setHere,
    );
    if (!track.current) setPlain(true);
    return () => {
      track.current?.destroy();
      canvas.remove();
    };
  }, [choices]);

  const steer = (on: boolean) => {
    setRunning(on);
    track.current?.steer(on);
    if (on) view.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div
        ref={view}
        role="img"
        aria-label="A runner on an athletics track, with a board for each country"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') steer(false);
          const key = KEYS[e.code];
          if (!running || !key) return;
          e.preventDefault();
          track.current?.key(key, true);
        }}
        onKeyUp={(e) => KEYS[e.code] && track.current?.key(KEYS[e.code], false)}
        onBlur={() => running && steer(false)}
        className={cn(VIEW, 'outline-none', running ? 'touch-none ring-2 ring-inset ring-amber-400' : 'touch-pan-y', plain && 'h-0 h-[0px] min-h-0')}
      >
        <div ref={holder} className="absolute inset-0" />
      </div>
      <Controls>
        {!answered && !plain && (
          <StageButton
            // Keeps the focus on the track when it is pressed while running
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => steer(!running)}
            aria-pressed={running}
          >
            {running ? 'Stop running' : 'Run yourself'}
          </StageButton>
        )}
        {running && <p className="text-center text-sm">Use the arrow keys, or hold the track where you want to run.</p>}
        <Choices
          round={round}
          answered={Boolean(answered)}
          chosen={now?.iso}
          onChoose={(iso) => {
            const i = choices.findIndex((c) => c.iso === iso);
            steer(false);
            setAsked(i);
            track.current?.send(i);
          }}
        />
        {!answered && (
          <div className="min-h-11" aria-live="polite">
            {now ? (
              <StageButton
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  steer(false);
                  onAnswer({ medal: judgePick(round, now.iso), said: `You chose ${called(now.name)}.` });
                }}
              >
                My answer is {called(now.name)}
              </StageButton>
            ) : (
              <p className="pt-2 text-sm">Run to a board to give your answer.</p>
            )}
          </div>
        )}
      </Controls>
    </>
  );
}
