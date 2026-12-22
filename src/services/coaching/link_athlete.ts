import { nanoid } from 'nanoid'
import type { ClientSource, Prisma } from '@prisma/client'

/**
 * Make someone the active athlete of a coach, whether they are new, came back, or already are.
 * `trainerProfileId` is the coach's trainer profile, not their user id. Run it inside a transaction.
 */
export async function linkAthlete(
  tx: Prisma.TransactionClient,
  trainerProfileId: string,
  athleteId: string,
  source: { source: ClientSource; invitationId?: string; notes?: string },
): Promise<'new' | 'returned' | 'already'> {
  const now = new Date()
  const pair = { trainerId: trainerProfileId, clientId: athleteId }
  const existing = await tx.trainer_clients.findUnique({
    where: { trainerId_clientId: pair },
    select: { id: true, status: true },
  })
  if (existing?.status === 'ACTIVE') return 'already'

  const link = { status: 'ACTIVE' as const, startDate: now, endDate: null, updatedAt: now, ...source }
  if (existing) await tx.trainer_clients.update({ where: { id: existing.id }, data: link })
  else await tx.trainer_clients.create({ data: { id: nanoid(), ...pair, ...link, goals: [] } })

  await tx.trainer_profiles.update({
    where: { id: trainerProfileId },
    data: { activeClients: { increment: 1 }, ...(!existing && { totalClients: { increment: 1 } }) },
  })
  return existing ? 'returned' : 'new'
}
