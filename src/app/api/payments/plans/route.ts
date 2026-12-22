import { z } from 'zod'
import { fail, ok, withAuth } from '@/lib/api'
import { cancelMyPlan, myPlans } from '@/services/payments/my_plans'

export const dynamic = 'force-dynamic'

const Body = z.object({ id: z.string().min(1) })

/** The plans you pay a coach for. */
export const GET = withAuth(async ({ session }) => ok(await myPlans(session.user.id)))

/** Cancel one: it runs until the end of the period already paid. */
export const DELETE = withAuth(async ({ session }, req) => {
  const body = Body.safeParse(await req.json().catch(() => null))
  if (!body.success) return fail('VALIDATION_ERROR', 'Which plan do you want to cancel?', 400)
  try {
    const cancelled = await cancelMyPlan(session.user.id, body.data.id)
    return cancelled ? ok(cancelled) : fail('NOT_FOUND', 'This plan was not found.', 404)
  } catch (error) {
    console.error('Cancel plan error:', error)
    return fail('INTERNAL', 'Stripe did not cancel your plan, so it is still running. Try again, or write to hello@beresol.eu and we will stop it.', 502)
  }
})
