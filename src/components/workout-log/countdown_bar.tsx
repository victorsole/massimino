'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Timer } from 'lucide-react';
import { addSeconds, finishCountdown, getCountdown, stopCountdown, subscribeCountdown } from '@/lib/workout/timer';
import { formatClock } from '@/lib/workout/numbers';

/** The rest between sets, at the bottom of every page while it runs. */
export function CountdownBar() {
  const countdown = useSyncExternalStore(subscribeCountdown, getCountdown, () => null);
  const [now, setNow] = useState(() => Date.now());
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!countdown) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= countdown.endsAt) finishCountdown();
    };
    tick();
    const id = setInterval(tick, 250);
    // A sleeping phone stops the clock; look again as soon as the person is back
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [countdown]);

  if (!countdown) return null;
  const left = Math.max(0, Math.ceil((countdown.endsAt - now) / 1000));
  const done = Math.min(100, Math.max(0, 100 - (left / countdown.seconds) * 100));
  const away = pathname !== '/workout-log';
  const button = 'min-h-11 rounded-lg px-3 text-sm font-semibold hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

  return (
    <div
      role="timer"
      aria-label={countdown.kind === 'rest' ? 'Rest between sets' : 'Time of this set'}
      className="fixed inset-x-0 bottom-0 z-40 bg-brand-primary pb-[env(safe-area-inset-bottom)] text-white shadow-lg"
    >
      <div className="h-1 bg-white/20">
        <div className="h-full bg-white transition-[width] duration-300 ease-linear" style={{ width: `${done}%` }} />
      </div>
      <div className="mx-auto flex max-w-3xl items-center gap-1 px-3 py-1.5">
        <Timer className="h-5 w-5 shrink-0" aria-hidden />
        <span className="ml-1 text-2xl font-bold tabular-nums">{formatClock(left)}</span>
        <button
          type="button"
          onClick={() => away && router.push('/workout-log')}
          disabled={!away}
          className="ml-2 min-w-0 flex-1 truncate text-left text-sm text-white/90 enabled:underline"
        >
          {away ? 'Back to your workout' : countdown.label}
        </button>
        <button type="button" className={button} onClick={() => addSeconds(-15)} aria-label="15 seconds less">−15</button>
        <button type="button" className={button} onClick={() => addSeconds(15)} aria-label="15 seconds more">+15</button>
        <button type="button" className={`${button} bg-white/15`} onClick={countdown.kind === 'work' ? finishCountdown : stopCountdown}>
          {countdown.kind === 'work' ? 'Done' : 'Skip'}
        </button>
      </div>
    </div>
  );
}
