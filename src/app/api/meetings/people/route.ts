import { ok, withAuth } from '@/lib/api'
import { inviteOptions } from '@/services/meetings/meetings'
import { meetingFailure } from '../handle'

export const dynamic = 'force-dynamic'

export const GET = withAuth(async ({ session }, req) => {
  try {
    return ok(await inviteOptions(session.user.id, req.nextUrl.searchParams.get('with')))
  } catch (error) {
    return meetingFailure(error)
  }
})
