import { ok, withAuth } from '@/lib/api';
import { todayFor } from '@/services/workout/today';

export const dynamic = 'force-dynamic';

/** GET - the running workout, today's session of your programme, your routines and your last workouts. */
export const GET = withAuth(async ({ session }) => ok(await todayFor(session.user.id)));
