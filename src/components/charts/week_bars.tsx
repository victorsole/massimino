'use client';

import { useState } from 'react';
import { cn } from '@/core/utils/common';
import { shortDay } from './use_width';

/** One bar per week. Tap or tab to a bar to read it; this week stands out. */
export function WeekBars({ label, weeks, format }: { label: string; weeks: { week: string; value: number }[]; format: (value: number) => string }) {
  const [at, setAt] = useState<number | null>(null);
  const most = Math.max(...weeks.map((w) => w.value), 1);
  const shown = weeks[at ?? weeks.length - 1];
  return (
    <figure className="m-0" aria-label={label}>
      <figcaption className="mb-2 text-sm" aria-live="polite">
        <strong className="tabular-nums">{format(shown.value)}</strong>{' '}
        <span className="text-muted-foreground">{at === null || at === weeks.length - 1 ? 'this week' : `in the week of ${shortDay(shown.week)}`}</span>
      </figcaption>
      <div className="flex h-36 items-end gap-0.5 border-b" onPointerLeave={() => setAt(null)}>
        {weeks.map((w, i) => (
          <button
            key={w.week}
            type="button"
            aria-label={`Week of ${shortDay(w.week)}: ${format(w.value)}`}
            onPointerEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onBlur={() => setAt(null)}
            onClick={() => setAt(i)}
            className="flex h-full min-w-0 flex-1 items-end justify-center rounded-t focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              className={cn('w-full max-w-6 rounded-t', i === (at ?? weeks.length - 1) ? 'bg-brand-primary' : 'bg-brand-primary/45')}
              style={{ height: w.value ? `${Math.max(3, (w.value / most) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{shortDay(weeks[0].week)}</span><span>This week</span></div>
    </figure>
  );
}
