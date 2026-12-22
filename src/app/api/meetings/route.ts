import { fail, ok, withAuth } from '@/lib/api'
import { checkRateLimit } from '@/lib/rate-limit'
import { createMeeting, listMeetings, meetingDetailsSchema, newMeetingSchema } from '@/services/meetings/meetings'
import { meetingFailure } from './handle'

export const dynamic = 'force-dynamic'

export const GET = withAuth(async ({ session }) => {
  try {
    return ok(await listMeetings(session.user.id))
  } catch (error) {
    return meetingFailure(error)
  }
})

export const POST = withAuth(async ({ session }, req) => {
  try {
    const body = await req.json().catch(() => ({}))
    const details = meetingDetailsSchema.parse(body)
    const guests = newMeetingSchema.parse(body)

    // Each meeting sends emails, so there is a limit. Checked last: a form with a mistake does not count
    const limit = { maxRequests: 20, windowMs: 60 * 60 * 1000, identifier: 'meetings' }
    if (!checkRateLimit(session.user.id, limit).success) {
      return fail('RATE_LIMITED', 'You have planned many meetings in a short time. Please try again in an hour.', 429)
    }
    return ok(await createMeeting(session.user.id, details, guests), { status: 201 })
  } catch (error) {
    return meetingFailure(error)
  }
})
