import { fail, ok, withAuth } from '@/lib/api'
import { prisma } from '@/core/database'
import { dayKey } from '@/lib/training_days'
import { listMeetings } from '@/services/meetings/meetings'

export const dynamic = 'force-dynamic'

/** What the calendar shows for ?month=YYYY-MM: exercises trained per day, and meetings. */
export const GET = withAuth(async ({ session }, req) => {
  const month = req.nextUrl.searchParams.get('month') ?? ''
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail('VALIDATION_ERROR', 'month must be YYYY-MM', 400)
  const start = new Date(`${month}-01T00:00:00Z`)
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))

  const [entries, meetings] = await Promise.all([
    prisma.workout_log_entries.findMany({
      where: { userId: session.user.id, date: { gte: start, lt: end } },
      select: { date: true, exercises: { select: { name: true } } },
      orderBy: [{ date: 'asc' }, { order: 'asc' }],
    }),
    listMeetings(session.user.id),
  ])

  const workouts: Record<string, string[]> = {}
  for (const entry of entries) {
    const names = (workouts[dayKey(entry.date)] ??= [])
    const name = entry.exercises?.name ?? 'Exercise'
    if (!names.includes(name)) names.push(name)
  }
  return ok({ workouts, meetings: meetings.filter((m) => !m.cancelled && m.myReply !== 'declined') })
})
