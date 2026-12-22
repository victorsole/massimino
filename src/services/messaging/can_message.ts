import { UserRole } from '@prisma/client';
import { prisma } from '@/core/database';
import { isBlocked } from '@/services/safety/blocks';

/**
 * May `senderId` write to `recipientId`? Never when one of them blocked the other. Otherwise
 * it follows what the Settings page promises:
 *  - a coach and their active athlete can always write to each other;
 *  - other verified trainers can, unless the recipient turned "Trainer messages" off
 *    (anyone can become a trainer, so the certificate is what opens this);
 *  - anyone else only if the recipient turned "Direct messages" on.
 */
export async function canMessage(senderId: string, recipientId: string): Promise<boolean> {
  if (senderId === recipientId || (await isBlocked(senderId, recipientId))) return false;

  const [sender, recipient, coachingLink] = await Promise.all([
    prisma.users.findUnique({
      where: { id: senderId },
      select: { role: true, status: true, trainerVerified: true },
    }),
    prisma.users.findUnique({
      where: { id: recipientId },
      select: {
        status: true,
        acceptDMs: true,
        safety_settings: {
          select: { allowDirectMessages: true, allowTrainerMessages: true },
        },
      },
    }),
    // trainer_clients.trainerId is a trainer profile id, not a user id
    prisma.trainer_clients.findFirst({
      where: {
        status: 'ACTIVE',
        OR: [
          { trainer_profiles: { userId: senderId }, clientId: recipientId },
          { trainer_profiles: { userId: recipientId }, clientId: senderId },
        ],
      },
      select: { id: true },
    }),
  ]);

  if (sender?.status !== 'ACTIVE' || recipient?.status !== 'ACTIVE') return false;
  if (coachingLink) return true;

  const settings = recipient.safety_settings;
  if (sender.role === UserRole.TRAINER && sender.trainerVerified && (settings?.allowTrainerMessages ?? true)) return true;
  return settings?.allowDirectMessages ?? recipient.acceptDMs;
}
