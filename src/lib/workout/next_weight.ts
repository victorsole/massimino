import type { DoneSet } from './records';

export interface NextWeight {
  weightKg: number;
  /** Why, in one sentence. */
  reason: string;
}

/**
 * The weight to use today, from last time (double progression: first add repetitions
 * within the range, then add weight and start again at the bottom).
 *
 * `step` is the smallest useful jump in kilograms. Null when there is nothing to go on:
 * no last time, a bodyweight or a timed exercise.
 */
export function nextWeight(
  lastTime: (DoneSet & { rpe?: number | null })[],
  goal: { min: number; max: number } | null,
  step: number,
  show: (kg: number) => string
): NextWeight | null {
  const sets = lastTime.filter((s) => !s.warmup && !s.seconds && s.weightKg > 0);
  if (sets.length === 0) return null;
  const top = Math.max(...sets.map((s) => s.weightKg));
  const work = sets.filter((s) => s.weightKg === top);
  const reps = work.map((s) => s.reps);
  const fewest = Math.min(...reps);
  const hardest = Math.max(...work.map((s) => s.rpe ?? 0));

  if (!goal) return { weightKg: top, reason: `Same as last time: ${show(top)}, ${reps.join(', ')} reps.` };

  if (fewest >= goal.max) {
    if (hardest >= 10) {
      return { weightKg: top, reason: `You reached ${goal.max} reps, but at full effort. Stay at ${show(top)} once more.` };
    }
    return { weightKg: top + step, reason: `You reached ${goal.max} reps on every set last time, so add ${show(step)}.` };
  }
  if (fewest < goal.min && Math.max(...reps) < goal.min) {
    const lighter = Math.max(step, Math.round((top * 0.9) / step) * step);
    return lighter < top
      ? { weightKg: lighter, reason: `Last time you stayed under ${goal.min} reps. Go a little lighter and build up again.` }
      : { weightKg: top, reason: `Stay at ${show(top)} until you reach ${goal.min} reps.` };
  }
  return { weightKg: top, reason: `Stay at ${show(top)} until every set reaches ${goal.max} reps.` };
}
