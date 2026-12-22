import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { prisma } from '@/core/database';
import { sessionToPlan } from '@/services/coaching/coach_access';

type Params = { sessionId: string; goalId: string };

const changes = z.object({
  completed: z.boolean().optional(),
  description: z.string().trim().min(1).max(1000).optional(),
  targetValue: z.number().finite().nullish(),
  targetDate: z.coerce.date().nullish(),
});

export const PATCH = withAuth<Params>(async ({ session }, req, { params }) => {
  const parsed = changes.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'This goal could not be read', 400);
  if (!(await sessionToPlan(session.user, params.sessionId))) return fail('NOT_FOUND', 'Goal not found', 404);

  const { completed } = parsed.data;
  // The goal has to belong to the session that was checked
  const { count } = await prisma.session_goals.updateMany({
    where: { id: params.goalId, sessionId: params.sessionId },
    data: { ...parsed.data, ...(completed !== undefined && { completedAt: completed ? new Date() : null }) },
  });
  return count ? ok({ id: params.goalId }) : fail('NOT_FOUND', 'Goal not found', 404);
});

export const DELETE = withAuth<Params>(async ({ session }, _req, { params }) => {
  if (!(await sessionToPlan(session.user, params.sessionId))) return fail('NOT_FOUND', 'Goal not found', 404);
  const { count } = await prisma.session_goals.deleteMany({ where: { id: params.goalId, sessionId: params.sessionId } });
  return count ? ok({ id: params.goalId }) : fail('NOT_FOUND', 'Goal not found', 404);
});
