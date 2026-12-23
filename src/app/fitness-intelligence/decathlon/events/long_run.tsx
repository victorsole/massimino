'use client';

// Event 4, scrollytelling: the picture stays while the story goes on, one step for each answer.

import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/core/utils/common';
import { Controls, StageButton, type EventProps } from '../controls';
import { PALETTE } from '../palette';
import { jobsShown, judgeSeries, type SeriesRound } from '../rounds';

const W = 560;
const H = 320;

export function LongRun({ round, answered, onAnswer }: EventProps<SeriesRound>) {
  const { points } = round;
  const [answers, setAnswers] = useState<boolean[]>([]);
  const step = answers.length; // the last point that is known
  const top = Math.max(...points.map((p) => p.jobs));
  const x = (year: number) => 56 + ((year - points[0].year) / (points[points.length - 1].year - points[0].year)) * (W - 100);
  // From zero, so that the height of the line is honest
  const y = (jobs: number) => H - 40 - (jobs / top) * (H - 90);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.year)} ${y(p.jobs)}`).join(' ');
  const lengths = points.map((p, i) => (i ? Math.hypot(x(p.year) - x(points[i - 1].year), y(p.jobs) - y(points[i - 1].jobs)) : 0));
  const whole = lengths.reduce((a, b) => a + b, 0);
  const drawn = lengths.slice(0, step + 1).reduce((a, b) => a + b, 0) / whole;

  const say = (up: boolean) => {
    const right = up === points[step + 1].jobs > points[step].jobs;
    const now = [...answers, right];
    setAnswers(now);
    if (now.length === points.length - 1) {
      const good = now.filter(Boolean).length;
      onAnswer({ medal: judgeSeries(good, now.length), said: `You had ${good} of ${now.length} right.` });
    }
  };

  return (
    <div className="grid items-center gap-x-8 px-4 pb-6 sm:px-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`People who work in sport in the EU, known up to ${points[step].year}: ${jobsShown(points[step].jobs)}`}>
        {[0, 0.5, 1, 1.5].map((m) => (
          <g key={m}>
            <path d={`M56 ${y(m * 1000)}H${W - 20}`} stroke={PALETTE.mist} strokeOpacity=".25" />
            <text x="46" y={y(m * 1000) + 4} textAnchor="end" className="text-[19px] sm:text-[12px]" fill={PALETTE.mist}>
              {m === 0 ? '0' : `${m}M`}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.year} x={x(p.year)} y={H - (i % 2 && i < 3 ? 4 : 18)} textAnchor="middle" className={cn('text-[19px] sm:text-[12px]', [1, 2, 4].includes(i) && 'max-sm:hidden')} fill={PALETTE.mist}>
            {p.year}
          </text>
        ))}
        <path d={line} fill="none" stroke={PALETTE.gold} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - drawn} className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none" />
        {points.map((p, i) => (
          <circle key={p.year} cx={x(p.year)} cy={y(p.jobs)} r="6" fill={PALETTE.cream} className="transition-opacity delay-500 duration-300 motion-reduce:transition-none" opacity={i <= step ? 1 : 0} />
        ))}
        <g className="transition-transform duration-700 motion-reduce:transition-none" style={{ transform: `translate(${x(points[step].year)}px, ${y(points[step].jobs)}px)` }}>
          <circle r="13" fill={PALETTE.gold} />
          <path d="M-5 0H5M-7 -4V4M7 -4V4" stroke={PALETTE.night} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      </svg>

      <div className="flex min-h-[230px] flex-col">
        <ol className="flex justify-center gap-1.5 lg:justify-start" aria-label="Your answers">
          {points.slice(1).map((p, i) => (
            <li key={p.year} className={cn('h-2.5 w-8 rounded-full', i >= step ? 'bg-paper/25' : answers[i] ? 'bg-emerald-400' : 'bg-red-400')}>
              <span className="sr-only">
                {p.year}: {i >= step ? 'not answered' : answers[i] ? 'right' : 'wrong'}
              </span>
            </li>
          ))}
        </ol>
        {/* The steps slide past, the one on now in full light */}
        <div className="relative mt-3 h-[4.25rem] overflow-hidden" aria-live="polite">
          <ol className="transition-transform duration-500 motion-reduce:transition-none" style={{ transform: `translateY(-${step * 4.25}rem)` }}>
            {points.map((p, i) => (
              <li key={p.year} aria-hidden={i !== step} className={cn('flex h-[4.25rem] flex-col justify-center text-center transition-opacity duration-300 lg:text-left', i === step ? 'opacity-100' : 'opacity-0')}>
                <span className="font-display text-xl font-bold sm:text-2xl">
                  {p.year}: {jobsShown(p.jobs)}
                </span>
                <span className="text-sm text-paper/85">
                  {i === 0 ? 'people work in sport in the EU.' : `${answers[i - 1] ? 'Right' : 'Wrong'}: it went ${p.jobs > points[i - 1].jobs ? 'up' : 'down'}.`}
                </span>
              </li>
            ))}
          </ol>
        </div>
        {!answered && (
          <Controls className="p-0 sm:px-0 lg:mx-0 lg:items-start">
            <p className="text-base font-medium">And in {points[step + 1]?.year}?</p>
            <div className="flex gap-3">
              <StageButton onClick={() => say(true)}>
                <TrendingUp className="mr-2 h-5 w-5" aria-hidden /> Up
              </StageButton>
              <StageButton onClick={() => say(false)}>
                <TrendingDown className="mr-2 h-5 w-5" aria-hidden /> Down
              </StageButton>
            </div>
          </Controls>
        )}
      </div>
    </div>
  );
}
