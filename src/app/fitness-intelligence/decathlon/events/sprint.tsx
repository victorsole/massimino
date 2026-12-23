'use client';

// Event 1, layered parallax: the stadium passes in layers, the nearest one fastest.
// The race is a bar chart: all start together and each runner stops at its own figure.

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { Choices, Controls, VIEW, type EventProps } from '../controls';
import { calm, ticker } from '../motion';
import { PALETTE } from '../palette';
import { called, judgePick, ranked, type PickRound } from '../rounds';

const SECONDS = 4.5;
const LANE = 11; // per cent of the height

function Runner({ colour }: { colour: string }) {
  return (
    <svg viewBox="0 0 48 60" className="h-full w-auto overflow-visible" aria-hidden="true">
      <g fill="none" stroke={colour} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round">
        <path className="fi-limb fi-limb-b" d="M24 36 L30 46 L22 56" opacity=".75" />
        <path className="fi-limb fi-limb-a" d="M24 36 L17 46 L9 50" />
        <path d="M27 20 L24 36" strokeWidth="9" />
        <path className="fi-arm fi-limb-b" d="M27 21 L35 27 L41 21" strokeWidth="5" />
        <path className="fi-arm fi-limb-a" d="M27 21 L18 27 L14 21" strokeWidth="5" opacity=".75" />
      </g>
      <circle cx="31" cy="8" r="6.5" fill={colour} />
    </svg>
  );
}

const COLOURS = [PALETTE.gold, PALETTE.cream, PALETTE.mist, '#E9977F'];

export function Sprint({ round, answered, onAnswer }: EventProps<PickRound>) {
  const view = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<string>();
  const [racing, setRacing] = useState(false);
  const draw = useRef<(time: number) => void>(() => {});
  const finish = useRef<() => void>(() => {});
  const best = ranked(round.choices)[0].value;

  // The stadium leans a little with the pointer, so its depth shows before the race
  useEffect(() => {
    const el = view.current!;
    const layers = [...el.querySelectorAll<HTMLElement>('[data-depth]')];
    const runners = [...el.querySelectorAll<HTMLElement>('[data-runner]')];
    let time = 0;
    let lean = 0;
    let goal = 0;
    const place = () => {
      const width = el.clientWidth;
      const start = width * 0.06;
      const room = width - start - (width < 640 ? 178 : 240);
      const k = time / SECONDS;
      const run = 1 - (1 - k) ** 1.7;
      layers.forEach((layer) => {
        const depth = Number(layer.dataset.depth);
        layer.style.transform = `translate3d(${(-(run * 900 * depth + lean * 26 * depth) - 30).toFixed(1)}px,0,0)`;
      });
      runners.forEach((runner, i) => {
        const share = round.choices[i].value / best;
        runner.style.transform = `translate3d(${(start + room * share * run).toFixed(1)}px,0,0)`;
      });
    };
    const clock = ticker(el, (seconds) => {
      lean += (goal - lean) * Math.min(1, seconds * 6);
      if (el.dataset.racing) time = Math.min(SECONDS, time + seconds);
      place();
      if (time >= SECONDS && el.dataset.racing) {
        delete el.dataset.racing;
        setRacing(false);
        finish.current();
      }
      return Boolean(el.dataset.racing) || Math.abs(goal - lean) > 0.01;
    });
    draw.current = (from) => {
      time = from;
      place();
      clock.wake();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || calm()) return;
      goal = (e.clientX - el.getBoundingClientRect().left) / el.clientWidth - 0.5;
      clock.wake();
    };
    const resize = new ResizeObserver(place);
    resize.observe(el);
    el.addEventListener('pointermove', move);
    return () => {
      clock.stop();
      resize.disconnect();
      el.removeEventListener('pointermove', move);
    };
  }, [round, best]);

  const choose = (iso: string) => {
    setChosen(iso);
    // The result waits for the finish
    finish.current = () => onAnswer({ medal: judgePick(round, iso), said: `You chose ${called(round.choices.find((c) => c.iso === iso)!.name)}.` });
    if (calm()) {
      draw.current(SECONDS);
      finish.current();
    } else {
      view.current!.dataset.racing = '1';
      setRacing(true);
      draw.current(0);
    }
  };

  return (
    <>
      <div ref={view} className={cn(VIEW, racing && 'fi-racing')}>
        <div aria-hidden="true" className="absolute inset-0">
          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="fi-dawn" x2="0" y2="1">
                <stop offset="0" stopColor={PALETTE.petrol} />
                <stop offset=".16" stopColor={PALETTE.petrolLight} />
                <stop offset=".36" stopColor="#F3D9A8" />
              </linearGradient>
            </defs>
            <rect width="100%" height="100%" fill="url(#fi-dawn)" />
          </svg>
          {/* The sun of Massimino, far away: it hardly moves */}
          <div data-depth=".04" className="absolute left-[68%] top-[7%] aspect-square h-[44%]">
            <svg viewBox="0 0 200 200" className="h-full w-full">
              <g fill={PALETTE.gold}>
                <circle cx="100" cy="100" r="52" />
                {Array.from({ length: 15 }, (_, i) => (
                  <path key={i} d="M91 40 L100 10 L109 40 Z" transform={`rotate(${i * 24} 100 100)`} />
                ))}
              </g>
            </svg>
          </div>
          <Layer depth=".12" className="bottom-[60%] h-[17%]" width={600} height={100} id="hills">
            <path d="M0 100 V62 Q75 20 150 56 T300 50 T450 58 T600 62 V100 Z" fill="#4F7187" />
          </Layer>
          <Layer depth=".34" className="bottom-[45%] h-[21%]" width={240} height={100} id="stand">
            <path d="M0 22 H240 V100 H0 Z" fill="#24475D" />
            <path d="M0 12 H240 V24 H0 Z" fill={PALETTE.petrol} />
            <path d="M18 24 V100 M138 24 V100" stroke="#1E3D52" strokeWidth="5" />
            {Array.from({ length: 66 }, (_, i) => (
              <circle key={i} cx={(i % 22) * 11 + 5 + (Math.floor(i / 22) % 2) * 4} cy={40 + Math.floor(i / 22) * 19} r="4.2" fill={[PALETTE.gold, PALETTE.mist, '#E9977F', PALETTE.petrolLight, PALETTE.cream][(i * 7) % 5]} opacity=".85" />
            ))}
          </Layer>
          <div className="absolute inset-x-0 bottom-0 h-[46%]" style={{ background: `linear-gradient(${PALETTE.trackDark}, ${PALETTE.track})` }} />
          {round.choices.map((c, i) => (
            <div key={c.iso} className="absolute inset-x-0 h-0.5 bg-paper/60" style={{ bottom: `${LANE * i}%` }} />
          ))}
          <Layer depth="1" className="bottom-0 h-[46%]" width={300} height={100} id="marks">
            <path d="M40 100 L62 0" stroke={PALETTE.cream} strokeWidth="3" opacity=".4" />
          </Layer>
        </div>

        {round.choices.map((c, i) => (
          <div key={c.iso} data-runner className="absolute left-0 flex h-[11%] items-end sm:h-[14%] gap-2 will-change-transform" style={{ bottom: `${LANE * (round.choices.length - 1 - i) + 1}%`, zIndex: i }}>
            <Runner colour={COLOURS[i]} />
            <span className={cn('mb-1 whitespace-nowrap rounded-full bg-blue-950 px-2.5 py-0.5 text-xs font-semibold text-paper sm:text-sm', chosen === c.iso && 'ring-2 ring-paper')}>
              {c.name}
              {answered && <span className="ml-1.5 tabular-nums">{c.shown}</span>}
            </span>
          </div>
        ))}
      </div>
      <Controls>
        <Choices round={round} answered={Boolean(answered)} chosen={chosen} onChoose={(iso) => !chosen && choose(iso)} />
      </Controls>
    </>
  );
}

/** A drawing repeated sideways, wide enough to pass by */
function Layer({ depth, className, width, height, id, children }: { depth: string; className: string; width: number; height: number; id: string; children: React.ReactNode }) {
  return (
    <div data-depth={depth} className={cn('absolute left-0 w-[calc(100%+1000px)] will-change-transform', className)}>
      <svg className="h-full w-full" preserveAspectRatio="xMinYMax slice">
        <defs>
          <pattern id={`fi-${id}`} width={width} height="100%" patternUnits="userSpaceOnUse">
            <svg width={width} height="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
              {children}
            </svg>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#fi-${id})`} />
      </svg>
    </div>
  );
}
