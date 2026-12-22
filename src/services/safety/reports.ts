import type { ViolationType } from '@prisma/client'
import { createSafetyReport, prisma } from '@/core/database'
import { sendEmail } from '@/services/email/email_service'
import { appUrl } from '@/lib/app-url'
import { REPORT_REASONS } from '@/lib/report_reasons'

const REPORTS_A_DAY = 10
const MODERATION_EMAIL = 'hello@beresol.eu'

/** A problem the person can fix; the message is safe to show. */
export class ReportError extends Error {}

/** Reports someone to the moderators. From a conversation, its last messages go with the report. */
export async function reportUser(
  reporterId: string,
  report: { userId: string; reason: ViolationType; details: string; roomId?: string | undefined },
): Promise<void> {
  const { userId, reason, details, roomId } = report
  if (userId === reporterId) throw new ReportError('You cannot report yourself.')
  const [reported, today] = await Promise.all([
    prisma.users.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.safety_reports.count({ where: { reporterId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } }),
  ])
  if (!reported) throw new ReportError('This person is no longer on Massimino.')
  if (today >= REPORTS_A_DAY) throw new ReportError(`You sent many reports today. Please write to ${MODERATION_EMAIL}.`)

  const messages = roomId ? await conversation(roomId, reporterId, userId) : []
  await createSafetyReport({
    reporterId,
    reportedUserId: userId,
    violationType: reason,
    description: details,
    ...(messages.length > 0 && { evidence: { messages }, contentType: 'CONVERSATION', contentId: roomId! }),
  })

  const sent = await sendEmail({
    to: MODERATION_EMAIL,
    subject: `Report on Massimino: ${REPORT_REASONS[reason]}`,
    text: `Someone reported ${reported.name || 'a member'}: ${REPORT_REASONS[reason]}.\n\nRead and answer it here:\n${appUrl()}/admin/moderation\n\nMassimino`,
  }).catch((error) => ({ success: false, error: String(error) }))
  if (!sent.success) console.error('Report email not sent:', sent.error)
}

/** The last messages between exactly these two people, or none if the room is not theirs. */
async function conversation(roomId: string, reporterId: string, reportedId: string) {
  const room = await prisma.chat_rooms.findFirst({
    where: {
      id: roomId,
      AND: [reporterId, reportedId].map((userId) => ({ chat_room_participants: { some: { userId } } })),
    },
    select: {
      chat_messages: {
        where: { deletedAt: null, senderId: { in: [reporterId, reportedId] } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { senderId: true, content: true, createdAt: true },
      },
    },
  })
  return (room?.chat_messages ?? []).reverse().map((m) => ({
    from: m.senderId === reporterId ? 'reporter' : 'reported',
    text: m.content,
    at: m.createdAt.toISOString(),
  }))
}
