import { z } from 'zod'
import { ok, withAuth } from '@/lib/api'
import { replyToMeeting } from '@/services/meetings/meetings'
import { meetingFailure } from '../../handle'

const schema = z.object({ joining: z.boolean() })

export const POST = withAuth<{ id: string }>(async ({ session }, req, { params }) => {
  try {
    const { joining } = schema.parse(await req.json().catch(() => ({})))
    return ok(await replyToMeeting(params.id, session.user.id, joining))
  } catch (error) {
    return meetingFailure(error)
  }
})
