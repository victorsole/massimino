/**
 * Calendar-day helpers for workout_log_entries.date, a day without a time (@db.Date)
 * that Prisma returns as midnight UTC. Compare days, never instants.
 */

export const dayKey = (d: Date): string => d.toISOString().slice(0, 10);

export const addDays = (d: Date, days: number): Date => new Date(d.getTime() + days * 24 * 60 * 60 * 1000);

export const startOfUtcDay = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Consecutive days trained. Still alive if the last one was yesterday: today is not over yet. */
export function currentStreak(trainedDates: Date[], now: Date = new Date()): number {
  const trained = new Set(trainedDates.map(dayKey));
  const today = startOfUtcDay(now);
  let cursor = trained.has(dayKey(today)) ? today : addDays(today, -1);
  let streak = 0;
  while (trained.has(dayKey(cursor))) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
