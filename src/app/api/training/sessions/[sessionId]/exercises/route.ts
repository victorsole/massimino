import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { prisma } from '@/core/database';
import { sessionToPlan } from '@/services/coaching/coach_access';
import { addPlannedSets } from '@/services/coaching/planned_sets';
import { notifyExercisesModified } from '@/lib/notifications/training-notifications';

type Params = { sessionId: string };

const plan = z.object({
  exerciseId: z.string().min(1),
  targetSets: z.coerce.number().int().min(1).max(50),
  targetReps: z.coerce.number().int().min(1).max(1000),
  targetWeight: z.coerce.number().min(0).max(2000).nullish(),
  targetRest: z.coerce.number().int().min(0).max(3600).nullish(),
  unit: z.enum(['KG', 'LB']).default('KG'),
});

const tellAthlete = (sessionId: string, athleteId: string, coachId: string, what: 'added' | 'removed') =>
  notifyExercisesModified(sessionId, athleteId, coachId, what).catch((err) => console.error('Failed to send notification:', err));

/** Plan an exercise in a session: one row for every set */
export const POST = withAuth<Params>(async ({ session }, req, { params }) => {
  const parsed = plan.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Choose an exercise, sets and reps', 400);
  const planned = await sessionToPlan(session.user, params.sessionId);
  if (!planned) return fail('NOT_FOUND', 'Session not found', 404);
  if (!planned.userId) return fail('CONFLICT', 'You can add exercises once the athlete has joined', 409);
  const { exerciseId, targetSets: sets, targetReps: reps, targetWeight, targetRest, unit } = parsed.data;
  if (!(await prisma.exercises.count({ where: { id: exerciseId } }))) return fail('NOT_FOUND', 'Exercise not found', 404);

  await addPlannedSets({ id: planned.id, userId: planned.userId, date: planned.date }, session.user.id, [
    { exerciseId, sets, reps, weight: targetWeight || null, unit, rest: targetRest || null },
  ]);
  void tellAthlete(planned.id, planned.userId, session.user.id, 'added');
  return ok({ sets });
});

export const DELETE = withAuth<Params>(async ({ session }, req, { params }) => {
  const exerciseId = req.nextUrl.searchParams.get('exerciseId');
  if (!exerciseId) return fail('VALIDATION_ERROR', 'Choose an exercise', 400);
  const planned = await sessionToPlan(session.user, params.sessionId);
  if (!planned) return fail('NOT_FOUND', 'Session not found', 404);
  if (!planned.userId) return fail('CONFLICT', 'You can change exercises once the athlete has joined', 409);

  const { count } = await prisma.workout_log_entries.deleteMany({ where: { sessionId: planned.id, exerciseId } });
  void tellAthlete(planned.id, planned.userId, session.user.id, 'removed');
  return ok({ removed: count });
});
