import { Menu, X } from 'lucide-react';
import { cn } from '@/core/utils/common';

/** The menu within reach of the thumb, on phones. It stays under pop-ups and the rest timer, and above the menu it closes. */
export function MenuButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const Icon = open ? X : Menu;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={open ? 'Close menu' : 'Open menu'}
      aria-expanded={open}
      className={cn(
        'fixed bottom-5 right-5 flex h-14 w-14 items-center justify-center rounded-full bg-brand-primary text-white shadow-lg shadow-brand-primary/25 transition-all hover:bg-primary-hover active:scale-95 md:hidden',
        open ? 'z-[60]' : 'z-30',
      )}
    >
      <Icon className="h-6 w-6" aria-hidden />
    </button>
  );
}
