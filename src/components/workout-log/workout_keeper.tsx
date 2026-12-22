'use client';

import { useEffect } from 'react';
import { useUserId } from '@/components/workout-log/use_user_id';
import { notify } from '@/lib/notify';
import { formatClock } from '@/lib/workout/numbers';
import { hasWaiting, workoutStore } from '@/lib/workout/store';
import { COUNTDOWN_END, type CountdownEnd } from '@/lib/workout/timer';
import { CountdownBar } from './countdown_bar';
import { tickSet } from './session/use_workout';

/** On every page: the rest countdown, and sending the sets that still wait for a connection. */
export function WorkoutKeeper() {
  const userId = useUserId();

  useEffect(() => {
    if (!userId) return;
    const store = () => workoutStore(userId, (message) => notify(message, 'error'));
    if (hasWaiting(userId)) void store().outbox.flush();
    const ended = (event: Event) => {
      const { kind, setId, elapsed } = (event as CustomEvent<CountdownEnd>).detail;
      if (kind !== 'work' || !setId) return;
      const block = store().get().workout?.blocks.find((b) => b.rows.some((r) => r.id === setId && !r.done));
      if (!block) return;
      store().type(block.key, setId, { time: formatClock(elapsed) });
      tickSet(store(), block.key, setId);
    };
    window.addEventListener(COUNTDOWN_END, ended);
    return () => window.removeEventListener(COUNTDOWN_END, ended);
  }, [userId]);

  return userId ? <CountdownBar /> : null;
}
