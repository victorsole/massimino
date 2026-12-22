import { calculateEpley1RM } from '@/core/utils/fitness';

/** A logged set reduced to what progress is measured by. Weights in kilograms. */
export interface DoneSet {
  weightKg: number;
  reps: number;
  /** Seconds held, for timed sets; null when counted in repetitions. */
  seconds?: number | null;
  warmup?: boolean;
}

export type RecordKind = 'weight' | 'strength' | 'reps' | 'time';

/** Estimated one-repetition maximum (Epley). Above 12 repetitions it says little, so it is left out. */
export function estimatedMax(set: DoneSet): number | null {
  if (set.warmup || set.seconds || set.weightKg <= 0 || set.reps < 1 || set.reps > 12) return null;
  return calculateEpley1RM(set.weightKg, set.reps);
}

/**
 * The record this set breaks against everything done before, or null.
 *
 * The first time someone does an exercise there is nothing to beat, so it is no record.
 * Bodyweight sets compare repetitions and timed sets compare time: they have no weight.
 */
export function recordBroken(set: DoneSet, before: DoneSet[]): RecordKind | null {
  const past = before.filter((s) => !s.warmup);
  if (set.warmup || past.length === 0) return null;

  if (set.seconds) {
    const comparable = past.filter((s) => s.seconds && s.weightKg >= set.weightKg);
    return comparable.length > 0 && comparable.every((s) => set.seconds! > s.seconds!) ? 'time' : null;
  }
  const counted = past.filter((s) => !s.seconds);
  if (counted.length === 0) return null;

  if (set.weightKg > 0) {
    if (counted.every((s) => set.weightKg > s.weightKg)) return 'weight';
    const max = estimatedMax(set);
    if (max && counted.every((s) => max > (estimatedMax(s) ?? 0) + 0.01)) return 'strength';
  }
  const sameOrHeavier = counted.filter((s) => s.weightKg >= set.weightKg);
  return sameOrHeavier.length > 0 && sameOrHeavier.every((s) => set.reps > s.reps) ? 'reps' : null;
}

export const RECORD_TEXT: Record<RecordKind, string> = {
  weight: 'New record: your heaviest set',
  strength: 'New record: your best estimated maximum',
  reps: 'New record: your most repetitions at this weight',
  time: 'New record: your longest hold',
};

/** Sets that no other set beats in both weight and repetitions (or time), plus the strongest one. */
export function unbeaten(sets: DoneSet[]): DoneSet[] {
  const working = sets.filter((s) => !s.warmup);
  const amount = (s: DoneSet) => s.seconds || s.reps;
  const kept: DoneSet[] = [];
  for (const timed of [false, true]) {
    let most = 0;
    working
      .filter((s) => Boolean(s.seconds) === timed)
      .sort((a, b) => b.weightKg - a.weightKg || amount(b) - amount(a))
      .forEach((s) => {
        if (amount(s) <= most) return;
        most = amount(s);
        kept.push(s);
      });
  }
  const strongest = working.reduce<DoneSet | null>(
    (best, s) => ((estimatedMax(s) ?? 0) > (best ? (estimatedMax(best) ?? 0) : 0) ? s : best),
    null
  );
  if (strongest && !kept.includes(strongest)) kept.push(strongest);
  return kept;
}

/** Which sets were records on the day they were done. Sets of one exercise, oldest first. */
export function replayRecords<T extends DoneSet & { id: string; volumeKg: number }>(
  sets: T[]
): { id: string; personalRecord: boolean; volumeRecord: boolean }[] {
  let best: DoneSet[] = [];
  let mostVolume: number | null = null;
  return sets.map((set) => {
    const flags = {
      id: set.id,
      personalRecord: recordBroken(set, best) !== null,
      volumeRecord: !set.warmup && mostVolume !== null && set.volumeKg > mostVolume,
    };
    if (!set.warmup) {
      best = unbeaten([...best, set]);
      mostVolume = Math.max(mostVolume ?? 0, set.volumeKg);
    }
    return flags;
  });
}
