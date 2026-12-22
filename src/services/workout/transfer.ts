import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/core/database/client';
import { matchExercise, plainName } from '@/lib/workout/exercise_name';
import { formatNumber, storedDuration } from '@/lib/workout/numbers';
import { SET_TYPE, type SetKind } from '@/lib/workout/plan';
import type { MovedSet, MovedWorkout } from '@/lib/workout/transfer';
import { exerciseIdFor, NAME_PREFIX } from '@/services/workout/library';
import { recountRecords, volumeOf } from '@/services/workout/sets';
import { calculateAverageWeight, parseDuration } from '@/types/workout';

/** Everything a person logged, oldest first. `zone` is where they are, so the hours are theirs. */
export async function exportWorkouts(userId: string, zone: string): Promise<MovedWorkout[]> {
  const rows = await prisma.workout_log_entries.findMany({
    where: { userId },
    select: {
      date: true, weight: true, unit: true, reps: true, duration: true, isWarmup: true, setType: true, actualRPE: true, formQuality: true, userComments: true,
      exercises: { select: { name: true } },
      workout_sessions: { select: { id: true, title: true, startTime: true, duration: true, sessionNotes: true } },
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }, { setNumber: 'asc' }],
  });
  const local = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' });
  const kindOf = (type: string): SetKind => (Object.keys(SET_TYPE) as SetKind[]).find((k) => k !== 'warmup' && SET_TYPE[k] === type) ?? 'normal';

  const workouts = new Map<string, MovedWorkout>();
  for (const row of rows) {
    const session = row.workout_sessions;
    const day = row.date.toISOString().slice(0, 10);
    const key = session?.id ?? day;
    if (!workouts.has(key)) {
      workouts.set(key, {
        title: session?.title ?? null,
        start: session ? local.format(session.startTime).replace(' ', 'T') : `${day}T12:00`,
        minutes: session?.duration ? Math.max(1, Math.round(session.duration / 60)) : null,
        note: session?.sessionNotes ?? null,
        sets: [],
      });
    }
    workouts.get(key)!.sets.push({
      exercise: row.exercises.name,
      kind: row.isWarmup ? 'warmup' : kindOf(row.setType),
      weight: calculateAverageWeight(row.weight),
      unit: row.unit,
      reps: row.reps,
      seconds: row.duration ? parseDuration(row.duration) : null,
      rpe: row.actualRPE,
      form: row.formQuality,
      note: row.userComments,
    });
  }
  return Array.from(workouts.values());
}

/** A workout on its way in: `start` is a moment, `day` the day it was for the person. */
export type IncomingWorkout = Omit<MovedWorkout, 'start'> & { start: string; day: string };

/** Only workouts that came from a file have this in their id, so an import can be undone and nothing else. */
const IMPORTED = 'imported-';
const idOf = (...parts: (string | number)[]) => IMPORTED + crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 40);
const minuteOf = (moment: Date) => Math.floor(moment.getTime() / 60_000);

/** Add workouts from a file. One that is already here is left alone, so the same file can be sent twice. */
export async function importWorkouts(userId: string, incoming: IncomingWorkout[]): Promise<{ added: string[]; already: number }> {
  const starts = incoming.map((w) => new Date(w.start).getTime());
  const days = Array.from(new Set(incoming.map((w) => w.day))).map((d) => new Date(d));
  const [sessions, loose, library] = await Promise.all([
    prisma.workout_sessions.findMany({
      where: { userId, startTime: { gte: new Date(Math.min(...starts) - 60_000), lte: new Date(Math.max(...starts) + 60_000) } },
      select: { startTime: true },
    }),
    // Sets logged without a workout come out of our own file as one workout per day
    prisma.workout_log_entries.findMany({ where: { userId, sessionId: null, date: { in: days } }, select: { date: true } }),
    prisma.exercises.findMany({
      where: { OR: [{ isActive: true }, { workout_log_entries: { some: { userId } } }] },
      select: { id: true, name: true, equipment: true },
      // The library goes last, so its exercises win over a name somebody typed
      orderBy: { isActive: 'asc' },
    }),
  ]);
  const taken = new Set(sessions.map((s) => minuteOf(s.startTime)));
  const looseDays = new Set(loose.map((l) => l.date.toISOString().slice(0, 10)));
  const isNew = (w: IncomingWorkout) => !taken.has(minuteOf(new Date(w.start))) && !(w.title === null && looseDays.has(w.day));
  const workouts = incoming.filter(isNew);
  if (workouts.length === 0) return { added: [], already: incoming.length };

  const byName = new Map(library.map((e) => [plainName(e.name), e]));
  const exerciseIds = new Map<string, string>();
  for (const name of Array.from(new Set(workouts.flatMap((w) => w.sets.map((s) => s.exercise))))) {
    exerciseIds.set(name, matchExercise(name, byName)?.id ?? (await exerciseIdFor(NAME_PREFIX + name)));
  }

  const now = new Date();
  const newSessions: Prisma.workout_sessionsCreateManyInput[] = [];
  const newSets: Prisma.workout_log_entriesCreateManyInput[] = [];
  for (const workout of workouts) {
    const id = idOf(userId, workout.start);
    const start = new Date(workout.start);
    const date = new Date(workout.day);
    const numbers = new Map<string, number>();
    const sets = workout.sets.map((s: MovedSet, i): Prisma.workout_log_entriesCreateManyInput => {
      const exerciseId = exerciseIds.get(s.exercise)!;
      const setNumber = (numbers.get(exerciseId) ?? 0) + 1;
      numbers.set(exerciseId, setNumber);
      const measured = {
        weight: formatNumber(s.weight, 2), unit: s.unit, reps: s.reps,
        duration: s.seconds ? storedDuration(s.seconds) : null, isWarmup: s.kind === 'warmup',
      };
      return {
        id: idOf(id, i), userId, sessionId: id, date, exerciseId, setNumber, order: String(setNumber), setType: SET_TYPE[s.kind],
        ...measured, trainingVolume: volumeOf(measured), actualRPE: s.rpe, formQuality: s.form, userComments: s.note,
        // One after the other, so they are shown in the order they were done
        createdAt: new Date(start.getTime() + i * 1000), updatedAt: now,
      };
    });
    const working = sets.filter((s) => !s.isWarmup);
    newSets.push(...sets);
    newSessions.push({
      id, userId, date, startTime: start, title: workout.title, sessionNotes: workout.note,
      endTime: workout.minutes ? new Date(start.getTime() + workout.minutes * 60_000) : start,
      duration: workout.minutes ? workout.minutes * 60 : null,
      isComplete: true, status: 'COMPLETED',
      totalSets: working.length,
      totalReps: working.reduce((sum, s) => sum + s.reps, 0),
      totalVolume: working.reduce((sum, s) => sum + (s.trainingVolume ?? 0), 0),
      updatedAt: now,
    });
  }
  await prisma.$transaction([
    prisma.workout_sessions.createMany({ data: newSessions, skipDuplicates: true }),
    prisma.workout_log_entries.createMany({ data: newSets, skipDuplicates: true }),
  ]);
  await recountRecords(userId, Array.from(new Set(exerciseIds.values())));
  return { added: newSessions.map((s) => s.id), already: incoming.length - workouts.length };
}

/** Take back workouts that came from a file. Workouts logged here are never touched. */
export async function undoImport(userId: string, ids: string[]): Promise<number> {
  const mine = { userId, AND: [{ id: { in: ids } }, { id: { startsWith: IMPORTED } }] };
  const sessions = (await prisma.workout_sessions.findMany({ where: mine, select: { id: true } })).map((s) => s.id);
  const inThem = { userId, sessionId: { in: sessions } };
  const exercises = await prisma.workout_log_entries.findMany({ where: inThem, select: { exerciseId: true }, distinct: ['exerciseId'] });
  await prisma.$transaction([
    prisma.workout_log_entries.deleteMany({ where: inThem }),
    prisma.workout_sessions.deleteMany({ where: { userId, id: { in: sessions } } }),
  ]);
  await recountRecords(userId, exercises.map((e) => e.exerciseId));
  return sessions.length;
}
