import { ok, withAuth } from '@/lib/api';
import { exerciseProgress, progressFor } from '@/services/workout/progress';

export const dynamic = 'force-dynamic';

/** GET ?today=YYYY-MM-DD - your year of training. GET ?exercise=id - one exercise, day by day. */
export const GET = withAuth(async ({ session }, req) => {
  const params = req.nextUrl.searchParams;
  const exercise = params.get('exercise');
  if (exercise) return ok(await exerciseProgress(session.user.id, exercise));
  const asked = params.get('today') ?? '';
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked));
  return ok(await progressFor(session.user.id, valid ? asked : new Date().toISOString().slice(0, 10)));
});
