'use client';

// The data decathlon: ten small games over the figures of this page, one on the stage at a time.
// Each event is loaded only when it is chosen. The questions are in rounds.ts.

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowRight, Map as MapIcon, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/core/utils/common';
import { Sprint } from './events/sprint';
import { Controls, MedalMark, StageButton, VIEW, type Answer, type EventProps } from './controls';
import { EVENT_IDS, ROUNDS, type EventId, type Medal } from './rounds';
import { useMedals } from './score';

const Waiting = () => (
  <div className={cn(VIEW, 'grid place-items-center text-paper')} role="status">
    Getting ready…
  </div>
);
// Each event only ever receives the kind of round it was written for (see ROUNDS)
const later = (load: () => Promise<unknown>) => dynamic(load as () => Promise<React.ComponentType<EventProps<any>>>, { ssr: false, loading: Waiting });

const EVENTS: Record<EventId, { name: string; how: string; View: React.ComponentType<EventProps<any>> }> = {
  sprint: { name: 'The sprint', how: 'Choose the winner. Each runner gets as far as its figure.', View: Sprint },
  headline: { name: 'The headline', how: 'Move the slider. The number gets heavier as it grows.', View: later(() => import('./events/headline').then((m) => m.Headline)) },
  crowd: { name: 'The crowd', how: 'Move the slider to light people up. Touch them, they move.', View: later(() => import('./events/crowd').then((m) => m.Crowd)) },
  'long-run': { name: 'The long run', how: 'Up or down? Answer six times to draw the line.', View: later(() => import('./events/long_run').then((m) => m.LongRun)) },
  postcards: { name: 'The postcards', how: 'Open the pictures, then choose one.', View: later(() => import('./events/postcards').then((m) => m.Postcards)) },
  mystery: { name: 'The mystery country', how: 'Drag the wheel to a country. Fewer clues, better medal.', View: later(() => import('./events/mystery').then((m) => m.Mystery)) },
  plates: { name: 'The weight plates', how: 'Lift the plates apart and compare their size. Then choose.', View: later(() => import('./events/plates').then((m) => m.Plates)) },
  lap: { name: 'The lap', how: 'Choose a name to run there, or press Run and steer yourself.', View: later(() => import('./events/lap').then((m) => m.Lap)) },
  pool: { name: 'The pool', how: 'Set the water level. Touch the water, it ripples.', View: later(() => import('./events/pool').then((m) => m.Pool)) },
  medals: { name: 'The medal shower', how: 'Push the medals aside and count the gold ones.', View: later(() => import('./events/medals').then((m) => m.Medals)) },
};

const TITLE: Record<Medal, string> = { gold: 'Gold medal', silver: 'Silver medal', bronze: 'Bronze medal' };

export function Decathlon() {
  const { won, win, reset } = useMedals();
  const [event, setEvent] = useState<EventId>('sprint');
  const [turn, setTurn] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  const rounds = ROUNDS[event];
  const round = rounds[turn % rounds.length];
  const place = EVENT_IDS.indexOf(event);
  const next = EVENT_IDS[(place + 1) % EVENT_IDS.length];
  const medals = Object.values(won);
  const { View, name, how } = EVENTS[event];

  const go = (id: EventId, scroll = false) => {
    setEvent(id);
    setTurn(0);
    setAnswer(null);
    if (scroll) stage.current?.focus({ preventScroll: true });
  };
  const again = () => {
    setTurn((n) => n + 1);
    setAnswer(null);
    stage.current?.focus({ preventScroll: true });
  };
  const seeOnAtlas = () => {
    window.dispatchEvent(new CustomEvent('atlas-layer', { detail: round.layerId }));
    document.getElementById('atlas')?.scrollIntoView();
  };

  // Keep the chosen event in sight in the row of buttons, without moving the page
  useEffect(() => {
    const row = list.current;
    const button = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && button) row.scrollTo({ left: button.offsetLeft - row.clientWidth / 2 + button.offsetWidth / 2, behavior: 'smooth' });
  }, [event]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700" aria-live="polite">
          {(['gold', 'silver', 'bronze'] as const).map((m) => (
            <span key={m} className="inline-flex items-center gap-1">
              <MedalMark medal={m} className="h-5 w-5" />
              <span className="tabular-nums">
                {medals.filter((x) => x === m).length} {m}
              </span>
            </span>
          ))}
          <span className="text-gray-600">{medals.length} of 10 events won</span>
        </p>
        {medals.length > 0 && (
          <Button variant="ghost" size="sm" className="min-h-11" onClick={reset}>
            <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden /> Start over
          </Button>
        )}
      </div>

      <nav aria-label="Events of the decathlon">
        <ol ref={list} className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0.5">
          {EVENT_IDS.map((id, i) => (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => go(id)}
                aria-current={id === event ? 'step' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  id === event ? 'border-transparent bg-brand-primary text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-brand-primary hover:text-brand-primary',
                )}
              >
                {won[id] ? <MedalMark medal={won[id]} className="h-5 w-5" /> : <span className="tabular-nums">{i + 1}</span>}
                {EVENTS[id].name}
                {won[id] && <span className="sr-only">, {won[id]} medal</span>}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div
        ref={stage}
        tabIndex={-1}
        role="group"
        aria-label={`Event ${place + 1} of 10: ${name}`}
        className="overflow-hidden rounded-card bg-blue-950 bg-gradient-to-b from-blue-800 to-blue-950 text-paper shadow-soft outline-none"
      >
        <div className="mx-auto max-w-3xl px-4 pb-4 pt-6 text-center sm:px-6">
          <p className="text-sm text-paper/85">{how}</p>
          <h3 className="mt-1 text-balance font-display text-xl font-bold sm:text-2xl">{round.question}</h3>
        </div>

        <View
          key={`${event}-${turn}`}
          round={round}
          answered={answer}
          onAnswer={(given: Answer) => {
            setAnswer(given);
            win(event, given.medal);
          }}
        />

        <div aria-live="polite">
          {answer && (
            <Controls className="border-t border-paper/15 bg-blue-950/60 pt-6 text-center max-w-none">
              <p className="flex items-center gap-2 font-display text-lg font-bold sm:text-xl">
                <MedalMark medal={answer.medal} className="h-8 w-8" />
                {answer.medal ? TITLE[answer.medal] : 'No medal this time'}
              </p>
              <p className="max-w-2xl text-pretty text-sm sm:text-base">
                {answer.said} {round.fact}
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <StageButton onClick={() => go(next, true)}>
                  {EVENTS[next].name} <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </StageButton>
                <Button variant="ghost" className="min-h-11 border border-paper/50 text-paper hover:bg-paper hover:text-petrol" onClick={again}>
                  {rounds.length > 1 ? 'Another question' : 'Play again'}
                </Button>
                {round.layerId && (
                  <Button variant="ghost" className="min-h-11 border border-paper/50 text-paper hover:bg-paper hover:text-petrol" onClick={seeOnAtlas}>
                    <MapIcon className="mr-1.5 h-4 w-4" aria-hidden /> See it on the atlas
                  </Button>
                )}
              </div>
              <p className="text-xs text-paper/80">
                Source:{' '}
                <a href={round.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-paper">
                  {round.source.name}
                </a>{' '}
                ({round.source.year})
              </p>
            </Controls>
          )}
        </div>
      </div>
    </div>
  );
}
