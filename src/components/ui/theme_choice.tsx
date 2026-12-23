'use client';

import { useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { chooseTheme, readTheme, type Theme } from '@/lib/theme';
import { cn } from '@/core/utils/common';

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'Same as device', Icon: Monitor },
];

function subscribe(changed: () => void) {
  window.addEventListener('themechange', changed);
  window.addEventListener('storage', changed);
  return () => {
    window.removeEventListener('themechange', changed);
    window.removeEventListener('storage', changed);
  };
}

export function ThemeChoice({ className }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as Theme);
  return (
    <div role="group" aria-label="Appearance" className={cn('flex flex-wrap gap-2', className)}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => chooseTheme(value)}
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors',
            theme === value
              ? 'border-brand-primary bg-brand-primary text-white'
              : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
