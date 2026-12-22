'use client';

import { cn } from '@/core/utils/common';

/** A row of buttons of which one, or none, is chosen. */
export function Choices<T extends string | number>({ label, options, value, onChoose, clearable = false }: {
  label: string;
  options: { value: T; text: string }[];
  value: T | null;
  onChoose: (value: T | null) => void;
  /** Tapping the chosen one again clears it. */
  clearable?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChoose(clearable && o.value === value ? null : o.value)}
          className={cn(
            'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            o.value === value ? 'border-brand-primary bg-brand-primary text-white' : 'border-input bg-background hover:bg-accent'
          )}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}
