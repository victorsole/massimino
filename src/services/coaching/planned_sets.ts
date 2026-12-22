import crypto from 'crypto';
import { prisma } from '@/core/database';

export interface PlannedExercise {
  exerciseId: string;
  sets: number;
  reps: number;
  weight?: number | null;
  unit?: 'KG' | 'LB';
  rest?: number | null;
  notes?: string | null;
}

/** What a coach plans in the session of an athlete: one row for every set, after what is there. */
export async function addPlannedSets(
  session: { id: string; userId: string; date: Date | null },
  coachId: string,
  exercises: PlannedExercise[]
) {
  const there = await prisma.workout_log_entries.findMany({ where: { sessionId: session.id }, select: { order: true, exerciseId: true, setNumber: true } });
  // The order is kept as text ("10" sorts before "9"), so it is counted here
  const last = Math.max(0, ...there.map((e) => parseInt(e.order, 10) || 0));
  // More sets of an exercise that is in the plan already count on from its last one
  const doneBefore = (exerciseId: string) => Math.max(0, ...there.filter((e) => e.exerciseId === exerciseId).map((e) => e.setNumber));
  const now = new Date();
  return prisma.workout_log_entries.createManyAndReturn({
    data: exercises.flatMap((exercise, i) => {
      const before = doneBefore(exercise.exerciseId);
      return Array.from({ length: exercise.sets }, (_, set) => ({
        id: crypto.randomUUID(),
        userId: session.userId,
        coachId,
        sessionId: session.id,
        date: session.date ?? now,
        exerciseId: exercise.exerciseId,
        order: String(last + i + 1),
        setNumber: before + set + 1,
        setType: 'STRAIGHT' as const,
        reps: exercise.reps,
        weight: String(exercise.weight || 0),
        unit: exercise.unit ?? ('KG' as const),
        restSeconds: exercise.rest || null,
        coachFeedback: exercise.notes || null,
        updatedAt: now,
      }));
    }),
  });
}
