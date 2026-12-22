import { ok, fail, withAuth } from '@/lib/api';
import { lastTimes } from '@/services/workout/sets';

/** GET ?ids=a,b,c&session=id - how you did these exercises last time, and what there is to beat. */
export const GET = withAuth(async ({ session }, req) => {
  const params = req.nextUrl.searchParams;
  const ids = Array.from(new Set((params.get('ids') ?? '').split(',').filter(Boolean)));
  if (ids.length === 0 || ids.length > 60) return fail('VALIDATION_ERROR', 'Ask for 1 to 60 exercises.', 400);
  return ok({ exercises: await lastTimes(session.user.id, ids, params.get('session') ?? undefined) });
});
