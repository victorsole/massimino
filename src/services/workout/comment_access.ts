import { prisma } from '@/core/database'
import { isBlocked } from '@/services/safety/blocks'

type Viewer = { id: string; role?: string | null }

/** Comments on a workout are between the athlete and their coach. */
async function mayDiscuss(viewer: Viewer, workout: { userId: string | null; coachId: string | null } | null): Promise<boolean> {
  if (!workout) return false
  if (viewer.role === 'ADMIN' || workout.userId === viewer.id) return true
  if (workout.coachId === viewer.id && !(await isBlocked(viewer.id, workout.userId))) return true
  if (!workout.userId) return false
  const coached = await prisma.trainer_clients.findFirst({
    where: { clientId: workout.userId, status: 'ACTIVE', trainer_profiles: { userId: viewer.id } },
    select: { id: true },
  })
  return coached !== null
}

const WHO = { userId: true, coachId: true } as const

export async function mayCommentOnSession(viewer: Viewer, sessionId: string): Promise<boolean> {
  return mayDiscuss(viewer, await prisma.workout_sessions.findUnique({ where: { id: sessionId }, select: WHO }))
}

/** `id` is a set (ENTRY) or a whole session (SESSION). */
export async function mayComment(viewer: Viewer, type: string, id: string): Promise<boolean> {
  if (type === 'SESSION') return mayCommentOnSession(viewer, id)
  return mayDiscuss(viewer, await prisma.workout_log_entries.findUnique({ where: { id }, select: WHO }))
}
