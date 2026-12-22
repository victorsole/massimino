import { z } from 'zod'
import { fail, ok, withAuth } from '@/lib/api'
import { blockUser, listBlocked, unblockUser } from '@/services/safety/blocks'

export const dynamic = 'force-dynamic'

const Body = z.object({ userId: z.string().min(1) })

export const GET = withAuth(async ({ session }) => ok(await listBlocked(session.user.id)))

export const POST = withAuth(async ({ session }, req) => {
  const body = Body.safeParse(await req.json().catch(() => null))
  const result = body.success && (await blockUser(session.user.id, body.data.userId))
  return result ? ok(result) : fail('VALIDATION_ERROR', 'This person cannot be blocked.', 400)
})

export const DELETE = withAuth(async ({ session }, req) => {
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!body.success) return fail('VALIDATION_ERROR', 'Whom do you want to unblock?', 400)
  await unblockUser(session.user.id, body.data.userId)
  return ok({ unblocked: true })
})
