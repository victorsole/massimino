import { RUNNING } from '@/services/payments/my_plans'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/core/database'

/**
 * Blocking works in both directions: neither person sees, finds or can reach the other.
 * The blocked person is not told.
 */

const between = (a: string, b: string) => ({ OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] })

export async function isBlocked(a: string, b: string | null | undefined): Promise<boolean> {
  if (!b || a === b) return false
  return (await prisma.user_blocks.findFirst({ where: between(a, b), select: { blockerId: true } })) !== null
}

/** Everyone this person blocked or was blocked by. */
export async function blockedIds(userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set()
  const rows = await prisma.user_blocks.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  })
  return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))
}

export async function listBlocked(userId: string) {
  const rows = await prisma.user_blocks.findMany({
    where: { blockerId: userId },
    select: { blocked: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  })
  return rows.map(({ blocked }) => ({ id: blocked.id, name: blocked.name || 'Massimino member' }))
}

/** Blocks someone and ends what the two had open. Resolves to false when there is no such person. */
export async function blockUser(userId: string, blockedId: string): Promise<{ paidPlan: boolean } | false> {
  if (userId === blockedId) return false
  const users = await prisma.users.findMany({ where: { id: { in: [userId, blockedId] } }, select: { id: true, email: true } })
  const emailOf = (id: string) => users.find((u) => u.id === id)?.email
  if (!emailOf(userId) || !emailOf(blockedId)) return false

  return prisma.$transaction(async (tx) => {
    await tx.user_blocks.upsert({
      where: { blockerId_blockedId: { blockerId: userId, blockedId } },
      create: { blockerId: userId, blockedId },
      update: {},
    })
    for (const [coach, athlete] of [[userId, blockedId], [blockedId, userId]] as const) {
      await endCoaching(tx, coach, athlete)
      await tx.coaching_requests.updateMany({
        where: { trainerId: coach, athleteId: athlete, status: 'PENDING' },
        data: { status: 'DECLINED', respondedAt: new Date() },
      })
      await tx.athlete_invitations.updateMany({
        where: { trainerId: coach, athleteEmail: { equals: emailOf(athlete)!, mode: 'insensitive' }, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      })
      await leaveMeetings(tx, coach, athlete)
      await leaveTeams(tx, coach, athlete)
    }
    await clearNotifications(tx, userId, blockedId)
    const plan = await tx.trainer_subscription_active.findFirst({
      where: { clientId: userId, status: { in: RUNNING }, endDate: null, trainer_subscriptions: { trainerId: blockedId } },
      select: { id: true },
    })
    return { paidPlan: plan !== null }
  })
}

export async function unblockUser(userId: string, blockedId: string): Promise<void> {
  await prisma.user_blocks.deleteMany({ where: { blockerId: userId, blockedId } })
}

/** The coach loses access to the athlete's workouts, health notes and progress. */
async function endCoaching(tx: Prisma.TransactionClient, coachId: string, athleteId: string) {
  const { count } = await tx.trainer_clients.updateMany({
    where: { clientId: athleteId, status: { in: ['ACTIVE', 'PAUSED'] }, trainer_profiles: { userId: coachId } },
    data: { status: 'INACTIVE', endDate: new Date(), updatedAt: new Date() },
  })
  if (count) {
    await tx.trainer_profiles.updateMany({
      where: { userId: coachId, activeClients: { gt: 0 } },
      data: { activeClients: { decrement: 1 } },
    })
  }
}

/** Takes the guest off the host's coming meetings. */
async function leaveMeetings(tx: Prisma.TransactionClient, hostId: string, guestId: string) {
  const meetings = await tx.live_workout_sessions.findMany({
    where: {
      trainerId: hostId,
      scheduledAt: { gte: new Date() },
      AND: [
        { sessionData: { path: ['kind'], equals: 'meeting' } },
        { sessionData: { path: ['invited'], array_contains: [guestId] } },
      ],
    },
    select: { id: true, sessionData: true },
  })
  for (const { id, sessionData } of meetings) {
    const data = sessionData as Prisma.JsonObject & { invited: string[] }
    await tx.live_workout_sessions.update({
      where: { id },
      data: { sessionData: { ...data, invited: data.invited.filter((g) => g !== guestId) } },
    })
    await tx.live_session_participants.deleteMany({ where: { sessionId: id, userId: guestId } })
  }
}

/** A team's coach reads its members' workouts, so the other person leaves the coach's teams. */
async function leaveTeams(tx: Prisma.TransactionClient, coachId: string, memberId: string) {
  const memberships = await tx.team_members.findMany({
    where: { userId: memberId, status: 'ACTIVE', teams: { trainerId: coachId } },
    select: { id: true, teamId: true },
  })
  for (const { id, teamId } of memberships) {
    await tx.team_members.update({ where: { id }, data: { status: 'LEFT', leftAt: new Date() } })
    await tx.teams.update({ where: { id: teamId }, data: { memberCount: { decrement: 1 } } })
  }
  await tx.team_applications.deleteMany({ where: { userId: memberId, status: 'PENDING', teams: { trainerId: coachId } } })
}

/** Unread lines from or about the blocked person should not keep asking for attention. */
async function clearNotifications(tx: Prisma.TransactionClient, userId: string, blockedId: string) {
  const rooms = await tx.chat_rooms.findMany({
    where: {
      type: 'DIRECT',
      AND: [userId, blockedId].map((id) => ({ chat_room_participants: { some: { userId: id } } })),
    },
    select: { id: true },
  })
  await tx.push_notifications.updateMany({
    where: {
      userId,
      readAt: null,
      OR: [
        { data: { path: ['aboutUserId'], equals: blockedId } },
        ...rooms.map(({ id }) => ({ data: { path: ['roomId'], equals: id } })),
      ],
    },
    data: { readAt: new Date() },
  })
}
