import { prisma } from '@/core/database/client';
import { addDays, exerciseDays, mondayOf, musclesPerWeek, perDay, perWeek, weekStreak, type LoggedSet } from '@/lib/workout/progress';
import { toKg } from '@/lib/units';
import { calculateAverageWeight, parseDuration } from '@/types/workout';

const SET = {
  date: true, weight: true, unit: true, reps: true, duration: true, isWarmup: true,
  exerciseId: true, exercises: { select: { name: true, muscleGroups: true } },
} as const;

type Row = { date: Date; weight: string; unit: string; reps: number; duration: string | null; isWarmup: boolean; exercises: { muscleGroups: string[] } };
const logged = (row: Row): LoggedSet => ({
  day: row.date.toISOString().slice(0, 10),
  weightKg: toKg(calculateAverageWeight(row.weight), row.unit),
  reps: row.reps,
  seconds: row.duration ? parseDuration(row.duration) : null,
  warmup: row.isWarmup,
  muscleGroups: row.exercises.muscleGroups,
});

/** A year of training. `today` is the person's own day. */
export async function progressFor(userId: string, today: string) {
  const from = addDays(mondayOf(today), -52 * 7);
  const [rows, exercises] = await Promise.all([
    prisma.workout_log_entries.findMany({ where: { userId, date: { gte: new Date(from), lte: new Date(today) } }, select: SET }),
    prisma.workout_log_entries.groupBy({
      by: ['exerciseId'],
      where: { userId, isWarmup: false },
      _count: { _all: true },
      _max: { date: true },
      orderBy: { _count: { exerciseId: 'desc' } },
      take: 200,
    }),
  ]);
  const names = await prisma.exercises.findMany({
    where: { id: { in: exercises.map((e) => e.exerciseId) } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(names.map((e) => [e.id, e.name]));
  const sets = rows.map(logged);
  const days = perDay(sets);
  return {
    days,
    weeks: perWeek(days, today, 12),
    streak: weekStreak(days, today),
    muscles: musclesPerWeek(sets, today),
    // Most done first: the one people want to see
    exercises: exercises.map((e) => ({
      id: e.exerciseId,
      name: nameOf.get(e.exerciseId) ?? 'Exercise',
      sets: e._count._all,
      lastDone: e._max.date?.toISOString().slice(0, 10) ?? null,
    })),
  };
}

export async function exerciseProgress(userId: string, exerciseId: string) {
  const rows = await prisma.workout_log_entries.findMany({ where: { userId, exerciseId }, select: SET, orderBy: { date: 'asc' } });
  return { days: exerciseDays(rows.map(logged)) };
}
