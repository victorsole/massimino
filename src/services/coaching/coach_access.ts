import { prisma } from '@/core/database';
import { isBlocked } from '@/services/safety/blocks';

/** Does this person coach that athlete now? Ids of users, not of trainer profiles. */
export async function isCoachOf(coachId: string, athleteId: string): Promise<boolean> {
  const relation = await prisma.trainer_clients.findFirst({
    where: { clientId: athleteId, status: 'ACTIVE', trainer_profiles: { userId: coachId } },
    select: { id: true },
  });
  return relation !== null;
}

type Viewer = { id: string; role?: string | null };

/**
 * The session, if this person may plan in it: its own coach, a coach of the athlete, or an administrator.
 * Null for everyone else, the same answer as for a session that does not exist.
 */
export async function sessionToPlan(viewer: Viewer, sessionId: string) {
  if (viewer.role !== 'TRAINER' && viewer.role !== 'ADMIN') return null;
  const session = await prisma.workout_sessions.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, coachId: true, date: true, athlete_invitation: { select: { trainerId: true } } },
  });
  if (!session) return null;
  if (viewer.role === 'ADMIN') return session;
  // The athlete has not joined yet: only the coach who invited them
  if (!session.userId) return session.athlete_invitation?.trainerId === viewer.id ? session : null;
  if (await isCoachOf(viewer.id, session.userId)) return session;
  return session.coachId === viewer.id && !(await isBlocked(viewer.id, session.userId)) ? session : null;
}

/** The session, if this person may read it: the athlete, or somebody who may plan in it */
export async function sessionToRead(viewer: Viewer, sessionId: string) {
  const own = await prisma.workout_sessions.findFirst({
    where: { id: sessionId, userId: viewer.id },
    select: { id: true, userId: true, coachId: true, date: true },
  });
  return own ?? sessionToPlan(viewer, sessionId);
}
