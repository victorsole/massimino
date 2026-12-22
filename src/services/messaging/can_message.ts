import { UserRole } from '@prisma/client';
import { prisma } from '@/core/database';

/**
 * May `senderId` write to `recipientId`? Follows what the Settings page promises:
 *  - a coach and their active athlete can always write to each other;
 *  - other trainers can, unless the recipient turned "Trainer messages" off
 *    (or accepts verified trainers only and this one is not verified);
 *  - anyone else only if the recipient turned "Direct messages" on.
 */
export async function canMessage(senderId: string, recipientId: string): Promise<boolean> {
  if (senderId === recipientId) return false;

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
          select: { allowDirectMessages: true, allowTrainerMessages: true, requireVerifiedTrainers: true },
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
  if (sender.role === UserRole.TRAINER && (settings?.allowTrainerMessages ?? true)) {
    return sender.trainerVerified || !settings?.requireVerifiedTrainers;
  }
  return settings?.allowDirectMessages ?? recipient.acceptDMs;
}
