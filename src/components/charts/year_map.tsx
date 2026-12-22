'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/core/utils/common';
import { addDays, mondayOf, type DayActivity } from '@/lib/workout/progress';
import { shortDay } from './use_width';

const SHADES = ['bg-muted', 'bg-brand-primary/30', 'bg-brand-primary/55', 'bg-brand-primary/75', 'bg-brand-primary'];
/** Sets in a day → how dark. */
const shade = (sets: number) => (sets === 0 ? 0 : sets < 8 ? 1 : sets < 15 ? 2 : sets < 25 ? 3 : 4);

/** A year of training, one square per day, one column per week. It opens on the latest weeks. */
export function YearMap({ days, today }: { days: DayActivity[]; today: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<string | null>(null);
  const sets = new Map(days.map((d) => [d.day, d.sets]));
  const start = addDays(mondayOf(today), -52 * 7);
  const weeks = Array.from({ length: 53 }, (_, i) => addDays(start, i * 7));
  useEffect(() => { scroller.current?.scrollTo({ left: scroller.current.scrollWidth }); }, []);

  const trained = days.filter((d) => d.day >= start).length;
  return (
    <figure className="m-0">
      <figcaption className="mb-2 text-sm" aria-live="polite">
        {at
          ? <><strong>{sets.get(at) ?? 0} sets</strong> <span className="text-muted-foreground">on {shortDay(at)}</span></>
          : <><strong>{trained} {trained === 1 ? 'day' : 'days'}</strong> <span className="text-muted-foreground">with a workout in the last year</span></>}
      </figcaption>
      <div ref={scroller} className="overflow-x-auto pb-1" tabIndex={0} role="img" aria-label={`Calendar of the last year: ${trained} days with a workout`}>
        <div className="flex w-max gap-[3px]" onPointerLeave={() => setAt(null)}>
          {weeks.map((week, i) => {
            const month = new Date(week).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
            const isNew = i > 0 && week.slice(0, 7) !== weeks[i - 1].slice(0, 7);
            return (
              <div key={week} className="flex w-3 flex-col gap-[3px]">
                <span className="h-4 whitespace-nowrap text-[11px] leading-4 text-muted-foreground">{isNew ? month : ''}</span>
                {Array.from({ length: 7 }, (_, d) => addDays(week, d)).map((day) => (
                  <span
                    key={day}
                    onPointerEnter={() => setAt(day)}
                    className={cn('h-3 w-3 rounded-[3px]', day > today ? 'invisible' : SHADES[shade(sets.get(day) ?? 0)])}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground" aria-hidden>
        Less{SHADES.map((s) => <span key={s} className={cn('h-3 w-3 rounded-[3px]', s)} />)}More sets
      </div>
    </figure>
  );
}
