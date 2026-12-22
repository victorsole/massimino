import type { Session } from 'next-auth'
import { prisma } from '@/core/database'

/** The same for a programme, which people can also follow. */
export const canOpenProgramme = (
  programme: { id: string; isPublic: boolean; isActive: boolean; createdBy: string },
  session: Session | null
): Promise<boolean> =>
  canSeeTemplate(programme, session, async () =>
    Boolean(await prisma.program_subscriptions.findFirst({
      where: { programId: programme.id, userId: session!.user.id },
      select: { id: true },
    }))
  )

/**
 * Who may open a template or programme that is not public: its author, administrators,
 * the author's athletes, and anyone who already follows it (passed as `follows`).
 */
export async function canSeeTemplate(
  template: { isPublic: boolean; isActive: boolean; createdBy: string },
  session: Session | null,
  follows: () => Promise<boolean> = async () => false
): Promise<boolean> {
  if (template.isPublic && template.isActive) return true
  const viewer = session?.user
  if (!viewer?.id) return false
  if (viewer.role === 'ADMIN' || viewer.id === template.createdBy) return true
  const coached = await prisma.trainer_clients.findFirst({
    where: { clientId: viewer.id, status: 'ACTIVE', trainer_profiles: { userId: template.createdBy } },
    select: { id: true },
  })
  return Boolean(coached) || follows()
}
