
"use server"

import { getServerSession } from 'next-auth'
import { nanoid } from 'nanoid'
import { authOptions } from '@/core'
import { revalidatePath } from 'next/cache'
import { prisma, updateSafetyReport } from '@/core/database'

const STATUSES = ['PENDING', 'INVESTIGATING', 'RESOLVED', 'DISMISSED'] as const

export async function updateReportStatusAction(formData: FormData) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') throw new Error('Unauthorized')

  const reportId = String(formData.get('reportId') || '')
  const status = STATUSES.find((s) => s === formData.get('status'))
  const resolution = String(formData.get('resolution') || '').trim()
  if (!reportId || !status) throw new Error('Missing fields')

  const report = await updateSafetyReport(reportId, {
    status,
    resolvedBy: session.user.id,
    ...(resolution && { resolution }),
  })
  if (status === 'RESOLVED' || status === 'DISMISSED') await tellReporter(report.reporterId)
  revalidatePath('/admin/moderation')
}

/** "Moderation updates" in Settings: get told when something you reported is reviewed. */
async function tellReporter(userId: string) {
  const settings = await prisma.safety_settings.findUnique({ where: { userId }, select: { moderationNotifications: true } })
  if (settings?.moderationNotifications === false) return
  await prisma.push_notifications.create({
    data: {
      id: nanoid(),
      userId,
      type: 'GENERAL',
      title: 'Your report was reviewed',
      body: 'Thank you for telling us. Our team has looked at your report.',
      data: { page: '/safety' },
    },
  })
}
