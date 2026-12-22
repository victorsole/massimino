import crypto from 'crypto'
import type { Prisma } from '@prisma/client'

/**
 * Anyone can be a trainer on Massimino, at once and for free: the role, and the trainer
 * profile their athletes link to. A certificate is optional and earns the verified badge,
 * which is what opens writing to strangers and changing the shared exercise library.
 * An administrator stays an administrator. Run it inside a transaction.
 */
export async function becomeTrainer(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.users.updateMany({ where: { id: userId, role: 'CLIENT' }, data: { role: 'TRAINER' } })
  await tx.trainer_profiles.upsert({
    where: { userId },
    update: {},
    create: { id: crypto.randomUUID(), userId, currency: 'EUR', timezone: 'Europe/Brussels', updatedAt: new Date() },
  })
}
