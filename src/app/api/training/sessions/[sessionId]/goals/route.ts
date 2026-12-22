import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { prisma } from '@/core/database';
import { sessionToPlan, sessionToRead } from '@/services/coaching/coach_access';
import { notifySessionUpdated } from '@/lib/notifications/training-notifications';

type Params = { sessionId: string };

const newGoal = z.object({
  type: z.enum(['challenge', 'progress', 'outcome']),
  description: z.string().trim().min(1).max(1000),
  targetValue: z.number().finite().nullish(),
  targetDate: z.coerce.date().nullish(),
});

/** The goals of a session, for the athlete and their coach */
export const GET = withAuth<Params>(async ({ session }, _req, { params }) => {
  if (!(await sessionToRead(session.user, params.sessionId))) return fail('NOT_FOUND', 'Session not found', 404);
  const goals = await prisma.session_goals.findMany({ where: { sessionId: params.sessionId }, orderBy: { createdAt: 'asc' } });
  return ok({ goals });
});

export const POST = withAuth<Params>(async ({ session }, req, { params }) => {
  const parsed = newGoal.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'A goal needs a type and a description', 400);
  const planned = await sessionToPlan(session.user, params.sessionId);
  if (!planned) return fail('NOT_FOUND', 'Session not found', 404);
  if (!planned.userId) return fail('CONFLICT', 'You can add goals once the athlete has joined', 409);

  const { type, description, targetValue, targetDate } = parsed.data;
  const goal = await prisma.session_goals.create({
    data: {
      id: uuidv4(),
      sessionId: planned.id,
      type,
      description,
      targetValue: targetValue ?? null,
      targetDate: targetDate ?? null,
      createdBy: session.user.id,
    },
  });
  notifySessionUpdated(planned.id, planned.userId, session.user.id, 'goal_added').catch((err) => console.error('Failed to send notification:', err));
  return ok({ goal });
});
