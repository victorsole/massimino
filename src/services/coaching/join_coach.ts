import { nanoid } from 'nanoid'
import type { Prisma } from '@prisma/client'

/**
 * An invited person becomes the coach's athlete: the link, the coach's counters and points,
 * a notification, and the invitation marked as accepted. Run it inside a transaction.
 */
export async function joinCoach(
  tx: Prisma.TransactionClient,
  invitation: { id: string; trainerId: string },
  athlete: { id: string; name: string | null; email: string },
): Promise<void> {
  const profile = await tx.trainer_profiles.findUnique({
    where: { userId: invitation.trainerId },
    select: { id: true },
  })
  if (!profile) throw new Error('Trainer profile not found')

  const now = new Date()
  await tx.athlete_invitations.update({
    where: { id: invitation.id },
    data: { status: 'ACCEPTED', acceptedAt: now },
  })

  const pair = { trainerId: profile.id, clientId: athlete.id }
  const existing = await tx.trainer_clients.findUnique({
    where: { trainerId_clientId: pair },
    select: { id: true, status: true },
  })
  if (existing?.status === 'ACTIVE') return

  const link = { status: 'ACTIVE' as const, startDate: now, endDate: null, source: 'INVITATION' as const, invitationId: invitation.id, updatedAt: now }
  if (existing) await tx.trainer_clients.update({ where: { id: existing.id }, data: link })
  else await tx.trainer_clients.create({ data: { id: nanoid(), ...pair, ...link, goals: [] } })

  await tx.trainer_profiles.update({
    where: { id: profile.id },
    data: { activeClients: { increment: 1 }, ...(!existing && { totalClients: { increment: 1 } }) },
  })

  const who = athlete.name || athlete.email
  // Points for a first time only. They belong to the coach's user, not to the trainer profile.
  if (!existing) {
    await tx.trainer_points.create({
      data: {
        trainerId: invitation.trainerId,
        pointType: 'INVITATION_ACCEPTED',
        points: 100,
        description: `${who} joined Massimino through your invitation`,
        metadata: { aboutUserId: athlete.id },
      },
    })
  }
  await tx.push_notifications.create({
    data: {
      id: nanoid(),
      userId: invitation.trainerId,
      type: 'ACHIEVEMENT',
      title: 'Athlete joined',
      body: `${who} accepted your invitation${existing ? '.' : '. You earned 100 points!'}`,
      data: { aboutUserId: athlete.id },
    },
  })
}
