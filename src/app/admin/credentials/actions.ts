'use server'

import crypto from 'crypto'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/core/database'
import { requireAdmin } from '@/lib/auth/require_admin'
import { sendEmail } from '@/services/email/email_service'
import { parseCredentials } from '@/services/trainer/credentials'
import { appUrl } from '@/lib/app-url'
import { watchProfile } from '@/services/search/page_news'

/**
 * Decide on the latest certificate of a person. Approving gives the verified badge, and makes
 * the person a trainer if they were not one yet.
 */
export async function reviewCredentialAction(formData: FormData): Promise<void> {
  const session = await requireAdmin()
  const userId = String(formData.get('userId') || '')
  const approved = formData.get('decision') === 'approve'
  const notes = String(formData.get('notes') || '').trim().slice(0, 1000)

  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { email: true, name: true, role: true, trainerCredentials: true },
  })
  const credentials = parseCredentials(user?.trainerCredentials)
  const latest = credentials.at(-1)
  if (!user || !latest || latest.status !== 'pending') return

  Object.assign(latest, {
    status: approved ? 'approved' : 'rejected',
    verifiedAt: new Date().toISOString(),
    verifiedBy: session.user.id,
    verificationNotes: notes || null,
  })

  const tell = approved ? await watchProfile(userId) : null
  await prisma.$transaction([
    prisma.users.update({
      where: { id: userId },
      data: {
        trainerCredentials: JSON.stringify(credentials),
        ...(approved && { trainerVerified: true, ...(user.role === 'CLIENT' && { role: 'TRAINER' as const }) }),
      },
      select: { id: true },
    }),
    ...(approved
      ? [
          prisma.trainer_profiles.upsert({
            where: { userId },
            update: { isVerified: true, updatedAt: new Date() },
            create: { id: crypto.randomUUID(), userId, isVerified: true, currency: 'EUR', timezone: 'Europe/Brussels', updatedAt: new Date() },
          }),
        ]
      : []),
  ])
  tell?.()

  const site = appUrl()
  const sent = await sendEmail({
    to: user.email,
    subject: approved ? 'You are now a verified trainer on Massimino' : 'About your trainer certificate on Massimino',
    text:
      `Hello${user.name ? ` ${user.name}` : ''},\n\n` +
      (approved
        ? `Your certificate has been approved. You can now invite athletes, plan meetings and create teams:\n${site}/my-athletes`
        : `We could not approve the certificate you sent. You can send another one from your profile:\n${site}/profile`) +
      (notes ? `\n\nNote from the reviewer: ${notes}` : '') +
      `\n\nMassimino`,
  })
  if (!sent.success) console.error('Credential decision email not sent:', sent.error)

  revalidatePath('/admin/credentials')
}
