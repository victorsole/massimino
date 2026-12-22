/** Turning logged sets into progress. Pure functions: days are "YYYY-MM-DD", weights are kilograms. */
import { MUSCLES, setsPerMuscle, type Muscle } from './muscles';
import { estimatedMax, type DoneSet } from './records';

export interface LoggedSet extends DoneSet {
  day: string;
  muscleGroups: string[];
}

export interface DayActivity {
  day: string;
  sets: number;
  volumeKg: number;
}

export interface WeekActivity {
  /** Its Monday. */
  week: string;
  workouts: number;
  sets: number;
  volumeKg: number;
}

const DAY_MS = 86_400_000;
export const addDays = (day: string, n: number): string => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
export const mondayOf = (day: string): string => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));

const volumeOf = (s: DoneSet) => (s.warmup || s.seconds ? 0 : s.weightKg * s.reps);

export function perDay(sets: LoggedSet[]): DayActivity[] {
  const days = new Map<string, DayActivity>();
  for (const s of sets) {
    if (s.warmup) continue;
    const day = days.get(s.day) ?? { day: s.day, sets: 0, volumeKg: 0 };
    days.set(s.day, { day: s.day, sets: day.sets + 1, volumeKg: day.volumeKg + volumeOf(s) });
  }
  return Array.from(days.values()).sort((a, b) => a.day.localeCompare(b.day));
}

/** The last `count` weeks up to today, empty ones included. A day with sets counts as a workout. */
export function perWeek(days: DayActivity[], today: string, count: number): WeekActivity[] {
  const last = mondayOf(today);
  const weeks = Array.from({ length: count }, (_, i): WeekActivity => (
    { week: addDays(last, -7 * (count - 1 - i)), workouts: 0, sets: 0, volumeKg: 0 }
  ));
  const byWeek = new Map(weeks.map((w) => [w.week, w]));
  for (const d of days) {
    const week = byWeek.get(mondayOf(d.day));
    if (!week) continue;
    week.workouts += 1;
    week.sets += d.sets;
    week.volumeKg += d.volumeKg;
  }
  return weeks;
}

/** Weeks in a row with a workout. A week that has only started does not break the row. */
export function weekStreak(days: DayActivity[], today: string): number {
  const trained = new Set(days.map((d) => mondayOf(d.day)));
  let week = mondayOf(today);
  if (!trained.has(week)) week = addDays(week, -7);
  let streak = 0;
  while (trained.has(week)) {
    streak += 1;
    week = addDays(week, -7);
  }
  return streak;
}

export interface MuscleWeek {
  muscle: Muscle;
  thisWeek: number;
  /** Per week, over the four weeks before this one. */
  before: number;
}

/** Working sets per muscle, most trained first. */
export function musclesPerWeek(sets: LoggedSet[], today: string): MuscleWeek[] {
  const monday = mondayOf(today);
  const from = addDays(monday, -28);
  const now = setsPerMuscle(sets.filter((s) => s.day >= monday && s.day <= today));
  const past = setsPerMuscle(sets.filter((s) => s.day >= from && s.day < monday));
  return MUSCLES
    .map((muscle) => ({ muscle, thisWeek: now[muscle], before: past[muscle] / 4 }))
    .sort((a, b) => b.thisWeek - a.thisWeek || b.before - a.before);
}

export type Measure = 'max' | 'weight' | 'reps' | 'time' | 'volume';

export interface ExerciseDay {
  day: string;
  /** The best estimated maximum of the day; null for bodyweight, timed or very long sets. */
  max: number | null;
  weight: number;
  reps: number;
  time: number;
  volume: number;
}

/** One exercise, day by day. */
export function exerciseDays(sets: LoggedSet[]): ExerciseDay[] {
  const days = new Map<string, ExerciseDay>();
  for (const s of sets) {
    if (s.warmup) continue;
    const d = days.get(s.day) ?? { day: s.day, max: null, weight: 0, reps: 0, time: 0, volume: 0 };
    const max = estimatedMax(s);
    days.set(s.day, {
      day: s.day,
      max: max === null ? d.max : Math.max(max, d.max ?? 0),
      weight: Math.max(d.weight, s.weightKg),
      reps: Math.max(d.reps, s.seconds ? 0 : s.reps),
      time: Math.max(d.time, s.seconds ?? 0),
      volume: d.volume + volumeOf(s),
    });
  }
  return Array.from(days.values()).sort((a, b) => a.day.localeCompare(b.day));
}

/** What says something about this exercise, the most telling first. */
export function measuresOf(days: ExerciseDay[]): Measure[] {
  const has = (m: Measure) => days.some((d) => (d[m] ?? 0) > 0);
  return (['max', 'weight', 'time', 'reps', 'volume'] as const).filter(has);
}
