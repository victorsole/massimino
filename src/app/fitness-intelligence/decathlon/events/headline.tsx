'use client';

// Event 2, moving type: the sentence grows heavy under the pointer, the number with the guess.
// When the guess is given the true number climbs out of the line.

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Controls, Guess, VIEW, type EventProps } from '../controls';
import { calm, ticker, type Ticker } from '../motion';
import { inHundred, judgeGuess, type GuessRound } from '../rounds';

const LIGHT = 340;
const HEAVY = 800;

/** Every letter keeps the room of its heaviest weight, so nothing moves aside when it grows */
function Letters({ text }: { text: string }) {
  return text.split(' ').map((word, w) => (
    <span key={w} className="inline-block whitespace-nowrap">
      {[...word].map((letter, i) => (
        <span key={i} className="inline-grid justify-items-center">
          <span className="invisible col-start-1 row-start-1 font-extrabold">{letter}</span>
          <span data-letter className="col-start-1 row-start-1 will-change-transform" style={{ fontWeight: LIGHT }}>
            {letter}
          </span>
        </span>
      ))}
      <span className="inline-block w-[.28em]" />
    </span>
  ));
}

export function Headline({ round, answered, onAnswer }: EventProps<GuessRound>) {
  const [guess, setGuess] = useState(50);
  const view = useRef<HTMLDivElement>(null);
  const clock = useRef<Ticker>(null);
  const shown = answered ? inHundred(round.value) : guess;

  useEffect(() => {
    const el = view.current!;
    const letters = [...el.querySelectorAll<HTMLElement>('[data-letter]')];
    if (calm()) {
      letters.forEach((l) => (l.style.fontWeight = '700'));
      return;
    }
    const weight = letters.map(() => 0);
    let pointer: [number, number] | null = null;
    // Until someone points at it, one slow wave crosses the sentence
    let wave = -0.3;
    clock.current = ticker(el, (seconds) => {
      const box = el.getBoundingClientRect();
      const spots = letters.map((l) => l.getBoundingClientRect());
      if (wave < 1.4) wave += seconds * 0.55;
      let busy = wave < 1.4;
      letters.forEach((letter, i) => {
        const x = spots[i].left + spots[i].width / 2 - box.left;
        const y = spots[i].top + spots[i].height / 2 - box.top;
        const goal = pointer ? Math.exp(-((x - pointer[0]) ** 2 + (y - pointer[1]) ** 2) / 9000) : Math.exp(-(((x / box.width - wave) / 0.14) ** 2));
        weight[i] += (goal - weight[i]) * Math.min(1, seconds * 9);
        if (Math.abs(goal - weight[i]) > 0.005) busy = true;
        letter.style.fontWeight = String(Math.round(LIGHT + (HEAVY - LIGHT) * weight[i]));
        letter.style.transform = `translateY(${(-weight[i] * 0.09).toFixed(3)}em)`;
      });
      return busy;
    });
    const move = (e: PointerEvent) => {
      pointer = [e.clientX - el.getBoundingClientRect().left, e.clientY - el.getBoundingClientRect().top];
      wave = 2;
      clock.current?.wake();
    };
    const leave = () => {
      pointer = null;
      clock.current?.wake();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    return () => {
      clock.current?.stop();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
    };
  }, []);

  return (
    <>
      <div ref={view} className={cn(VIEW, 'grid touch-pan-y place-items-center px-4 sm:px-10')}>
        <p className="sr-only">
          {round.before} {answered ? inHundred(round.value) : 'how many'} {round.after}
        </p>
        <p aria-hidden="true" className="max-w-5xl text-center font-display text-[clamp(1.6rem,4.6vw,3.6rem)] leading-[1.15] tracking-tight">
          <Letters text={round.before} />
          <span className="inline-block overflow-hidden px-[.08em] align-bottom">
            <span
              key={answered ? 'true' : 'guess'}
              className={cn('inline-block min-w-[1.4em] text-[1.9em] leading-none tabular-nums text-amber-400', answered && 'fi-climb')}
              style={{ fontWeight: 200 + shown * 7 }}
            >
              {shown}
            </span>
          </span>{' '}
          <Letters text={round.after} />
        </p>
      </div>
      <Controls>
        <Guess
          label="Your number:"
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
