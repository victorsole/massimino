import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/api'
import { meetingCalendarFile } from '@/services/meetings/meetings'
import { meetingFailure } from '../../handle'

export const dynamic = 'force-dynamic'

export const GET = withAuth<{ id: string }>(async ({ session }, _req, { params }) => {
  try {
    return new NextResponse(await meetingCalendarFile(params.id, session.user.id), {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="massimino-meeting.ics"',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    return meetingFailure(error)
  }
})
