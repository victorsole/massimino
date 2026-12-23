import type { Prisma } from '@prisma/client';
import { prisma } from '@/core/database/client';
import { nextPosition } from '@/lib/programme_sessions';
import { programmeDay, type PlannedExercise, type ProgrammeDay } from '@/lib/programme_today';
import { withProgrammeText } from '@/services/workout/programme_text';
import { plainName } from '@/lib/workout/exercise_name';
import { NAME_PREFIX } from '@/services/workout/library';

const EXERCISE = { select: { id: true, name: true, muscleGroups: true, equipment: true, imageUrl: true } } as const;

/** A programme with its stored weeks. */
export const PROGRAMME = {
  legendary_athlete: { select: { name: true } },
  program_phases: {
    orderBy: { phaseNumber: 'asc' },
    include: {
      microcycles: {
        orderBy: { weekNumber: 'asc' },
        include: {
          workouts: {
            orderBy: { dayNumber: 'asc' },
            include: {
              workout_exercises: {
                orderBy: { exerciseOrder: 'asc' },
                include: { exercises: { select: { id: true, name: true } }, exercise_slots: { select: { slotLabel: true } } },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.program_templatesInclude;

const linkedSession = (progress: unknown): string | null => {
  const id = progress && typeof progress === 'object' && !Array.isArray(progress) ? (progress as any).activeSessionId : null;
  return typeof id === 'string' ? id : null;
};

export interface PlanExercise extends PlannedExercise {
  exerciseId: string;
  muscles: string[];
  equipment: string[];
  image: string | null;
}

export interface TodayProgramme extends Omit<ProgrammeDay, 'exercises'> {
  subscriptionId: string;
  name: string;
  athlete: string | null;
  /** The running session, when it belongs to this programme. */
  sessionId: string | null;
  exercises: PlanExercise[];
}

/** Find each exercise in the library by exactly its name: "Walking" is not "Walking Lunge". */
export async function inLibrary(exercises: PlannedExercise[]): Promise<PlanExercise[]> {
  if (exercises.length === 0) return [];
  const unknown = exercises.some((e) => !e.exerciseId);
  const library = await prisma.exercises.findMany({
    where: unknown ? {} : { id: { in: exercises.map((e) => e.exerciseId!) } },
    ...EXERCISE,
    orderBy: { isActive: 'asc' },
  });
  const byId = new Map(library.map((e) => [e.id, e]));
  // Later ones win, so an exercise of the library goes before one somebody typed
  const byName = new Map(library.map((e) => [plainName(e.name), e]));
  return exercises.map((e) => {
    const found = (e.exerciseId && byId.get(e.exerciseId)) || byName.get(plainName(e.name));
    return {
      ...e,
      exerciseId: found?.id ?? NAME_PREFIX + (e.name.replace(/\s*\(.*?\)\s*/g, ' ').trim() || e.name).slice(0, 100).trim(),
      name: found?.name ?? e.name,
      muscles: found?.muscleGroups ?? [],
      equipment: found?.equipment ?? [],
      image: found?.imageUrl ?? null,
    };
  });
}

/** Where someone is in the programme they follow, or null without one. */
export async function currentDay(userId: string) {
  const sub = await prisma.program_subscriptions.findFirst({
    where: { userId, isActive: true },
    orderBy: [{ isCurrentlyActive: 'desc' }, { startDate: 'desc' }],
    include: { program_templates: { include: PROGRAMME } },
  });
  if (!sub?.program_templates) return null;
  const programme = withProgrammeText(sub.program_templates);
  const day = programmeDay(programme, sub.currentWeek || 1, sub.currentDay || 1);
  return day && { sub, day, name: programme.name, athlete: programme.legendary_athlete?.name ?? null };
}

/** Today's workout of the current programme, or null without one. */
export async function todaysProgramme(userId: string): Promise<TodayProgramme | null> {
  const current = await currentDay(userId);
  if (!current) return null;
  const { sub, day, name, athlete } = current;
  return {
    ...day,
    subscriptionId: sub.id,
    name,
    athlete,
    sessionId: linkedSession(sub.progressData),
    exercises: await inLibrary(day.exercises),
  };
}

/** Everything the Today tab needs, in one answer. */
export async function todayFor(userId: string) {
  const [session, programme, routines, recent] = await Promise.all([
    prisma.workout_sessions.findFirst({
      where: { userId, isComplete: false },
      orderBy: { startTime: 'desc' },
      select: {
        id: true, title: true, date: true, startTime: true, coachId: true,
        workout_log_entries: { include: { exercises: EXERCISE }, orderBy: [{ createdAt: 'asc' }, { setNumber: 'asc' }] },
      },
    }),
    todaysProgramme(userId),
    prisma.workout_templates.findMany({
      where: { createdBy: userId, isActive: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true, name: true,
        workout_template_exercises: {
          orderBy: { order: 'asc' },
          select: { sets: true, reps: true, weight: true, restTime: true, notes: true, supersetGroup: true, exercises: EXERCISE },
        },
      },
    }),
    prisma.workout_sessions.findMany({
      where: { userId, isComplete: true, totalSets: { gt: 0 } },
      orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
      take: 3,
      select: { id: true, title: true, date: true, totalSets: true, duration: true },
    }),
  ]);

  return {
    session: session && {
      id: session.id,
      title: session.title,
      date: session.date,
      startTime: session.startTime,
      coached: session.coachId !== null && session.coachId !== userId,
      entries: session.workout_log_entries,
    },
    programme,
    routines: routines.map((r) => ({
      id: r.id,
      name: r.name,
      exercises: r.workout_template_exercises.map((e) => ({
        name: e.exercises.name,
        exerciseId: e.exercises.id,
        muscles: e.exercises.muscleGroups,
        equipment: e.exercises.equipment,
        image: e.exercises.imageUrl,
        sets: e.sets,
        dose: e.reps,
        weight: e.weight,
        rest: e.restTime,
        notes: e.notes,
        section: null,
        superset: e.supersetGroup,
      })),
    })),
    recent,
  };
}

/** The new session is this programme's workout of the day: finishing it moves the programme on. */
export async function linkToProgramme(userId: string, subscriptionId: string, sessionId: string): Promise<void> {
  const sub = await prisma.program_subscriptions.findFirst({ where: { id: subscriptionId, userId } });
  if (!sub) return;
  const progress = sub.progressData && typeof sub.progressData === 'object' && !Array.isArray(sub.progressData) ? sub.progressData : {};
  await prisma.program_subscriptions.update({
    where: { id: sub.id },
    data: { progressData: { ...progress, activeSessionId: sessionId }, updatedAt: new Date() },
  });
}

/**
 * After finishing a session, move on the programme it belongs to. A free workout leaves
 * every programme where it is. Null when no programme was waiting for this session.
 */
export async function advanceProgramme(userId: string, sessionId: string): Promise<{ name: string; finished: boolean } | null> {
  const sub = await prisma.program_subscriptions.findFirst({
    where: { userId, progressData: { path: ['activeSessionId'], equals: sessionId } },
    include: { program_templates: { include: PROGRAMME } },
  });
  if (!sub?.program_templates) return null;
  const programme = withProgrammeText(sub.program_templates);
  const [week, day] = [sub.currentWeek || 1, sub.currentDay || 1];
  const next = nextPosition(programme, week, day);
  await prisma.program_subscriptions.update({
    where: { id: sub.id },
    data: {
      // After the last workout it stays there, so it does not disappear
      currentWeek: next?.week ?? week,
      currentDay: next?.day ?? day,
      workoutsCompleted: { increment: 1 },
      lastWorkoutCompletedAt: new Date(),
      progressData: { ...(sub.progressData as object), activeSessionId: null },
      updatedAt: new Date(),
    },
  });
  return { name: programme.name, finished: !next };
}
