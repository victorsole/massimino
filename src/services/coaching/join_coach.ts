import { nanoid } from 'nanoid'
import type { Prisma } from '@prisma/client'
import { linkAthlete } from './link_athlete'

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

  await tx.athlete_invitations.update({
    where: { id: invitation.id },
    data: { status: 'ACCEPTED', acceptedAt: new Date() },
  })

  const link = await linkAthlete(tx, profile.id, athlete.id, { source: 'INVITATION', invitationId: invitation.id })
  if (link === 'already') return

  const who = athlete.name || athlete.email
  // Points for a first time only. They belong to the coach's user, not to the trainer profile.
  if (link === 'new') {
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
      body: `${who} accepted your invitation${link === 'new' ? '. You earned 100 points!' : '.'}`,
      data: { aboutUserId: athlete.id },
    },
  })
}
