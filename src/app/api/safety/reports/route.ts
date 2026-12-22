import { ViolationType } from '@prisma/client'
import { z } from 'zod'
import { fail, ok, withAuth } from '@/lib/api'
import { ReportError, reportUser } from '@/services/safety/reports'

const Body = z.object({
  userId: z.string().min(1),
  reason: z.nativeEnum(ViolationType),
  details: z.string().trim().max(2000).default(''),
  roomId: z.string().optional(),
})

export const POST = withAuth(async ({ session }, req) => {
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!body.success) return fail('VALIDATION_ERROR', 'Please choose a reason.', 400)
  try {
    await reportUser(session.user.id, body.data)
    return ok({ reported: true }, { status: 201 })
  } catch (error) {
    if (error instanceof ReportError) return fail('VALIDATION_ERROR', error.message, 400)
    throw error
  }
})
