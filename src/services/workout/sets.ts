import crypto from 'crypto';
import type { Prisma, workout_log_entries } from '@prisma/client';
import { prisma } from '@/core/database/client';
import { calculateAverageWeight, calculateTrainingVolume, parseDuration } from '@/types/workout';
import { findExerciseId, exerciseIdFor } from '@/services/workout/library';
import { toKg } from '@/lib/units';
import { storedDuration } from '@/lib/workout/numbers';
import { recordBroken, replayRecords, unbeaten, type DoneSet } from '@/lib/workout/records';
import type { CreateWorkoutLogEntryInput, UpdateWorkoutLogEntryInput } from '@/core/utils/workout-validation';

type Measured = Pick<workout_log_entries, 'weight' | 'unit' | 'reps' | 'duration' | 'isWarmup'>;
const MEASURED = { weight: true, unit: true, reps: true, duration: true, isWarmup: true } as const;

export const asDone = (set: Measured): DoneSet => ({
  weightKg: toKg(calculateAverageWeight(set.weight), set.unit),
  reps: set.reps,
  seconds: set.duration ? parseDuration(set.duration) : null,
  warmup: set.isWarmup,
});

/** Kilograms lifted in a set. Warm-ups and timed sets do not count as training volume. */
export const volumeOf = (set: Measured): number =>
  set.isWarmup || set.duration
    ? 0
    : calculateTrainingVolume(1, set.reps, calculateAverageWeight(set.weight), set.unit);

async function recordsOf(userId: string, exerciseId: string, set: Measured, exceptId: string) {
  const before = await prisma.workout_log_entries.findMany({
    where: { userId, exerciseId, id: { not: exceptId } },
    select: { ...MEASURED, trainingVolume: true },
  });
  const working = before.filter((s) => !s.isWarmup);
  const volume = volumeOf(set);
  return {
    personalRecord: recordBroken(asDone(set), before.map(asDone)) !== null,
    volumeRecord: volume > 0 && working.length > 0 && working.every((s) => volume > (s.trainingVolume ?? 0)),
  };
}

/** Mark the records of these exercises again, set by set from the first day. For many sets at once. */
export async function recountRecords(userId: string, exerciseIds: string[]): Promise<void> {
  const sets = await prisma.workout_log_entries.findMany({
    where: { userId, exerciseId: { in: exerciseIds } },
    select: { ...MEASURED, id: true, exerciseId: true, personalRecord: true, volumeRecord: true },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }, { setNumber: 'asc' }],
  });
  const flags = exerciseIds.flatMap((exerciseId) => replayRecords(
    sets.filter((s) => s.exerciseId === exerciseId).map((s) => ({ ...s, ...asDone(s), volumeKg: volumeOf(s) }))
  ));
  const before = new Map(sets.map((s) => [s.id, s]));
  for (const field of ['personalRecord', 'volumeRecord'] as const) {
    for (const value of [true, false]) {
      const ids = flags.filter((f) => f[field] === value && before.get(f.id)?.[field] !== value).map((f) => f.id);
      if (ids.length > 0) await prisma.workout_log_entries.updateMany({ where: { id: { in: ids }, userId }, data: { [field]: value } });
    }
  }
}

/** Recalculate a session's totals from its sets. Called whenever a set is added, changed or removed. */
export async function recomputeSessionTotals(sessionId: string): Promise<void> {
  const agg = await prisma.workout_log_entries.aggregate({
    where: { sessionId, isWarmup: false },
    _count: { _all: true },
    _sum: { reps: true, trainingVolume: true },
  });
  await prisma.workout_sessions.updateMany({
    where: { id: sessionId },
    data: {
      totalSets: agg._count._all,
      totalReps: agg._sum.reps ?? 0,
      totalVolume: agg._sum.trainingVolume ?? 0,
      updatedAt: new Date(),
    },
  });
}

/**
 * Save one set. The app may choose the id: a phone that lost its connection sends the same
 * set again later, and it must not be saved twice.
 */
export async function saveSet(
  userId: string,
  input: CreateWorkoutLogEntryInput,
  coachId?: string
): Promise<workout_log_entries> {
  const id = input.id ?? crypto.randomUUID();
  if (input.id) {
    const already = await prisma.workout_log_entries.findUnique({ where: { id } });
    if (already?.userId === userId) return already;
    if (already) throw new Error('This set could not be saved');
  }

  const exerciseId = await exerciseIdFor(input.exerciseId);
  const set: Measured = {
    weight: input.weight,
    unit: input.unit,
    reps: input.reps,
    duration: input.seconds ? storedDuration(input.seconds) : null,
    isWarmup: input.isWarmup ?? false,
  };
  const [entry] = await prisma.$transaction([
    prisma.workout_log_entries.create({
      data: {
        id,
        userId,
        coachId: coachId ?? null,
        sessionId: input.sessionId ?? null,
        date: new Date(input.date),
        exerciseId,
        order: `${input.setNumber}${input.setType === 'STRAIGHT' ? '' : (input.subOrder ?? 'A')}`,
        setNumber: input.setNumber,
        setType: input.setType,
        ...set,
        trainingVolume: volumeOf(set),
        ...(await recordsOf(userId, exerciseId, set, id)),
        intensity: input.intensity ?? null,
        intensityType: input.intensityType ?? null,
        tempo: input.tempo ?? null,
        restSeconds: input.restSeconds ?? null,
        actualRPE: input.actualRPE ?? null,
        formQuality: input.formQuality ?? null,
        userComments: input.userComments ?? null,
        coachFeedback: input.coachFeedback ?? null,
        updatedAt: new Date(),
      },
    }),
    prisma.exercises.update({
      where: { id: exerciseId },
      data: { usageCount: { increment: 1 }, lastUsed: new Date() },
    }),
  ]);
  if (entry.sessionId) await recomputeSessionTotals(entry.sessionId);
  return entry;
}

/** Change a set. Only what is sent changes; null empties a field. Null when it is not theirs. */
export async function changeSet(
  id: string,
  userId: string,
  input: UpdateWorkoutLogEntryInput
): Promise<workout_log_entries | null> {
  const existing = await prisma.workout_log_entries.findFirst({ where: { id, userId } });
  if (!existing) return null;

  const { id: _id, sessionId: _sessionId, subOrder: _subOrder, date, seconds, ...fields } = input;
  const data: Prisma.workout_log_entriesUncheckedUpdateInput = {
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)),
    ...(date !== undefined && { date: new Date(date) }),
    ...(seconds !== undefined && { duration: seconds ? storedDuration(seconds) : null }),
  };
  const measured = { ...existing, ...(data as Partial<Measured>) };
  const exerciseId = input.exerciseId ? await exerciseIdFor(input.exerciseId) : existing.exerciseId;

  const updated = await prisma.workout_log_entries.update({
    where: { id },
    data: {
      ...data,
      exerciseId,
      trainingVolume: volumeOf(measured),
      ...(await recordsOf(userId, exerciseId, measured, id)),
      updatedAt: new Date(),
    },
  });
  if (updated.sessionId) await recomputeSessionTotals(updated.sessionId);
  return updated;
}

export interface PastSet {
  weight: number;
  unit: string;
  reps: number;
  seconds: number | null;
  rpe: number | null;
  warmup: boolean;
}

export interface LastTime {
  exerciseId: string;
  /** The day it was last done, YYYY-MM-DD. */
  date: string;
  sets: PastSet[];
  /** What the person wrote about it that day. */
  notes: string[];
  /** The sets no other set beats: enough to tell whether a new one is a record. */
  best: DoneSet[];
}

/** How each exercise went last time, and what there is to beat. The running session is left out. */
export async function lastTimes(userId: string, exerciseIds: string[], sessionId?: string): Promise<LastTime[]> {
  // An exercise logged under its own name may exist already; answer with the id that was asked for
  const asked = new Map<string, string>();
  for (const sent of exerciseIds) {
    const id = await findExerciseId(sent);
    if (id) asked.set(id, sent);
  }
  if (asked.size === 0) return [];
  const rows = await prisma.workout_log_entries.findMany({
    where: {
      userId,
      exerciseId: { in: Array.from(asked.keys()) },
      ...(sessionId && { OR: [{ sessionId: null }, { sessionId: { not: sessionId } }] }),
    },
    select: { ...MEASURED, exerciseId: true, date: true, sessionId: true, setNumber: true, actualRPE: true, userComments: true },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 5000,
  });

  const byExercise = new Map<string, typeof rows>();
  for (const row of rows) byExercise.set(row.exerciseId, [...(byExercise.get(row.exerciseId) ?? []), row]);

  return Array.from(byExercise, ([exerciseId, sets]) => {
    const latest = sets[0];
    const thatDay = sets
      .filter((s) => s.date.getTime() === latest.date.getTime() && s.sessionId === latest.sessionId)
      .reverse()
      .sort((a, b) => a.setNumber - b.setNumber);
    return {
      exerciseId: asked.get(exerciseId) ?? exerciseId,
      date: latest.date.toISOString().slice(0, 10),
      sets: thatDay.map((s) => ({
        weight: calculateAverageWeight(s.weight),
        unit: s.unit,
        reps: s.reps,
        seconds: s.duration ? parseDuration(s.duration) : null,
        rpe: s.actualRPE,
        warmup: s.isWarmup,
      })),
      notes: Array.from(new Set(thatDay.map((s) => s.userComments?.trim()).filter((n): n is string => Boolean(n)))),
      best: unbeaten(sets.map(asDone)),
    };
  });
}
