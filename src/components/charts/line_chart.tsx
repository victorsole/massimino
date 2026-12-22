'use client';

import { useState } from 'react';
import { niceTicks, shortDay, useWidth } from './use_width';

interface Props {
  /** What it shows, for people who cannot see it. */
  label: string;
  points: { day: string; value: number }[];
  /** A smoothed line over the points, such as a seven-day average. The points become dots. */
  trend?: { name: string; values: number[] };
  goal?: number | null;
  pointName: string;
  format: (value: number) => string;
}

const HEIGHT = 220;
const PAD = { top: 16, right: 14, bottom: 26, left: 44 };

/** A line over time, spaced by date. One scale, one colour; the exact numbers are in the table below it. */
export function LineChart({ label, points, trend, goal, pointName, format }: Props) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);

  const values = [...points.map((p) => p.value), ...(goal ? [goal] : [])];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const room = (high - low || high || 1) * 0.1;
  const ticks = niceTicks(Math.max(0, low - room), high + room);
  const [bottom, top] = [ticks[0], ticks[ticks.length - 1]];
  const times = points.map((p) => Date.parse(p.day));
  const [first, last] = [times[0], times[times.length - 1]];
  const x = (time: number) => PAD.left + (last === first ? 0.5 : (time - first) / (last - first)) * (width - PAD.left - PAD.right);
  const y = (value: number) => PAD.top + (1 - (value - bottom) / (top - bottom || 1)) * (HEIGHT - PAD.top - PAD.bottom);
  const path = (line: number[]) => line.map((v, i) => `${i ? 'L' : 'M'}${x(times[i]).toFixed(1)} ${y(v).toFixed(1)}`).join('');

  const nearest = (clientX: number, svg: SVGSVGElement) => {
    const mouse = clientX - svg.getBoundingClientRect().left;
    let best = 0;
    times.forEach((t, i) => { if (Math.abs(x(t) - mouse) < Math.abs(x(times[best]) - mouse)) best = i; });
    setAt(best);
  };
  const shown = at === null ? null : points[at];
  const few = points.length <= 30;

  return (
    <figure className="m-0">
      {(trend || goal) && (
        <figcaption className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className={trend ? 'h-2 w-2 rounded-full bg-brand-primary/40' : 'h-0.5 w-4 bg-brand-primary'} />{pointName}</span>
          {trend && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-brand-primary" />{trend.name}</span>}
          {goal && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-amber-700" />Goal: {format(goal)}</span>}
        </figcaption>
      )}
      <div ref={box} className="relative w-full" style={{ height: HEIGHT }}>
        {width > 0 && points.length > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${label}: from ${format(points[0].value)} on ${shortDay(points[0].day)} to ${format(points[points.length - 1].value)} on ${shortDay(points[points.length - 1].day)}`}
            onPointerMove={(e) => nearest(e.clientX, e.currentTarget)}
            onPointerDown={(e) => nearest(e.clientX, e.currentTarget)}
            onPointerLeave={() => setAt(null)}
            className="touch-pan-y"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">{format(t).replace(/ ?(kg|lbs|%|cm|in)$/, '')}</text>
              </g>
            ))}
            {goal && <line x1={PAD.left} x2={width - PAD.right} y1={y(goal)} y2={y(goal)} strokeWidth={2} className="stroke-amber-700" />}
            <path d={path(trend?.values ?? points.map((p) => p.value))} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-brand-primary" />
            {(trend || few) && points.map((p, i) => (
              <circle key={i} cx={x(times[i])} cy={y(p.value)} r={trend ? 3 : 4} className={trend ? 'fill-brand-primary/40' : 'fill-brand-primary stroke-card'} strokeWidth={trend ? 0 : 2} />
            ))}
            {at !== null && shown && (
              <>
                <line x1={x(times[at])} x2={x(times[at])} y1={PAD.top} y2={HEIGHT - PAD.bottom} className="stroke-muted-foreground" />
                <circle cx={x(times[at])} cy={y(shown.value)} r={6} strokeWidth={2} className="fill-brand-primary stroke-card" />
              </>
            )}
            <text x={PAD.left} y={HEIGHT - 6} className="fill-muted-foreground text-[11px]">{shortDay(points[0].day)}</text>
            {last !== first && <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" className="fill-muted-foreground text-[11px]">{shortDay(points[points.length - 1].day)}</text>}
          </svg>
        )}
        {at !== null && shown && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: Math.min(Math.max(x(times[at]), 70), width - 70) }}
          >
            <strong className="block text-sm tabular-nums">{format(shown.value)}</strong>
            <span className="text-muted-foreground">{shortDay(shown.day)}{trend && `, average ${format(trend.values[at])}`}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
