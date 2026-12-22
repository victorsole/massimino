import { ok, withAuth } from '@/lib/api'
import { cancelMeeting, meetingDetailsSchema, updateMeeting } from '@/services/meetings/meetings'
import { meetingFailure } from '../handle'

type Params = { id: string }

export const PATCH = withAuth<Params>(async ({ session }, req, { params }) => {
  try {
    const details = meetingDetailsSchema.parse(await req.json().catch(() => ({})))
    return ok(await updateMeeting(params.id, session.user.id, details))
  } catch (error) {
    return meetingFailure(error)
  }
})

/** Cancels the meeting and tells everyone. It stays in the list as cancelled. */
export const DELETE = withAuth<Params>(async ({ session }, _req, { params }) => {
  try {
    return ok(await cancelMeeting(params.id, session.user.id))
  } catch (error) {
    return meetingFailure(error)
  }
})
