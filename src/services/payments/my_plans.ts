import type { Prisma, SubscriptionStatus } from '@prisma/client'
import { prisma } from '@/core/database/client'
import { cancelStripeSubscription } from '@/core/integrations/stripe'

const EVERY: Record<string, string> = { WEEKLY: 'per week', MONTHLY: 'per month', QUARTERLY: 'every 3 months', YEARLY: 'per year' }

/** "MONTHLY" → "per month" */
export const terms = (interval: string): string => EVERY[interval.toUpperCase()] ?? interval.toLowerCase()

export interface MyPlan {
  id: string
  planId: string
  name: string
  trainer: string
  /** In cents. */
  price: number
  terms: string
  /** The day it stops, once cancelled. */
  endsOn: string | null
  /** The last payment did not go through. */
  unpaid: boolean
}

/** A plan in one of these states may still charge someone's card. */
export const RUNNING = ['ACTIVE', 'TRIAL', 'PAST_DUE', 'UNPAID'] satisfies SubscriptionStatus[]

/** The plans someone pays a coach for, also those cancelled but not finished. */
export async function myPlans(clientId: string): Promise<MyPlan[]> {
  const rows = await prisma.trainer_subscription_active.findMany({
    where: { clientId, status: { in: RUNNING }, OR: [{ endDate: null }, { endDate: { gt: new Date() } }] },
    orderBy: { startDate: 'desc' },
    include: { trainer_subscriptions: { select: { name: true, price: true, interval: true, users: { select: { name: true } } } } },
  })
  return rows.map(({ trainer_subscriptions: plan, ...row }) => ({
    id: row.id,
    planId: row.subscriptionId,
    name: plan.name,
    trainer: plan.users.name ?? 'your coach',
    price: plan.price,
    terms: terms(plan.interval),
    endsOn: row.endDate?.toISOString() ?? null,
    unpaid: row.status === 'PAST_DUE' || row.status === 'UNPAID',
  }))
}

const PLAN = {
  users: { select: { name: true } },
  trainer_subscriptions: { select: { name: true, trainerId: true, users: { select: { name: true } } } },
} as const

type Row = Prisma.trainer_subscription_activeGetPayload<{ include: typeof PLAN }>

/**
 * Stop the payments of a plan at the end of the period already paid. It throws when Stripe
 * refuses: saying "cancelled" while the card is still charged would be the worst answer.
 */
async function stopPaying(row: Row): Promise<Date | null> {
  let endDate: Date | null = new Date()
  // The column has the name of the payment provider used before Stripe. Without an id nothing is charged.
  if (row.mollieSubscriptionId) {
    const trainer = await prisma.trainer_profiles.findUnique({
      where: { userId: row.trainer_subscriptions.trainerId },
      select: { businessAddress: true },
    })
    const account = (trainer?.businessAddress as { stripeAccountId?: string } | null)?.stripeAccountId
    if (!account) throw new Error(`The coach of plan ${row.id} has no Stripe account to cancel it in`)
    const stopped = await cancelStripeSubscription(row.mollieSubscriptionId, account)
    const end = stopped.cancel_at ?? stopped.items?.data[0]?.current_period_end
    endDate = end ? new Date(end * 1000) : null
  }
  // Stripe has stopped it: from here nothing may make this look like a failure
  await prisma.trainer_subscription_active
    .update({
      where: { id: row.id },
      data: { endDate, updatedAt: new Date(), ...(!row.mollieSubscriptionId && { status: 'CANCELLED' as const }) },
    })
    .catch((error) => console.error('Cancelled in Stripe, not noted here:', error))
  return endDate
}

async function tell(userId: string, title: string, body: string, page: string): Promise<void> {
  await prisma.push_notifications
    .create({ data: { id: crypto.randomUUID(), userId, title, body, type: 'GENERAL', data: { page } } })
    .catch((error) => console.error('Someone was not told about a cancelled plan:', error))
}

/** An athlete stops a plan. Null when it is not theirs. */
export async function cancelMyPlan(clientId: string, id: string): Promise<{ endsOn: string | null } | null> {
  const row = await prisma.trainer_subscription_active.findFirst({ where: { id, clientId, status: { in: RUNNING } }, include: PLAN })
  if (!row) return null
  if (row.endDate) return { endsOn: row.endDate.toISOString() }
  const endsOn = await stopPaying(row)
  const { name, trainerId } = row.trainer_subscriptions
  await tell(trainerId, 'A plan was cancelled', `${row.users.name ?? 'An athlete'} cancelled "${name}".`, '/dashboard/business')
  return { endsOn: endsOn?.toISOString() ?? null }
}

/**
 * A coach ends a plan: nobody new can take it, and those who pay for it keep it until the end of
 * the period they paid. The plan counts as ended once every payment has stopped: until then it is
 * paused, and ending it again tries those that Stripe refused.
 */
export async function endPlan(subscriptionId: string): Promise<{ stopped: number; refused: number }> {
  const mark = (status: 'PAUSED' | 'CANCELLED') =>
    prisma.trainer_subscriptions.update({ where: { id: subscriptionId }, data: { status, updatedAt: new Date() } })
  await mark('PAUSED')
  const rows = await prisma.trainer_subscription_active.findMany({
    where: { subscriptionId, status: { in: RUNNING }, endDate: null },
    include: PLAN,
  })
  let stopped = 0
  for (const row of rows) {
    try {
      const endsOn = await stopPaying(row)
      stopped++
      const day = endsOn?.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      const { name, users } = row.trainer_subscriptions
      await tell(row.clientId, 'A plan is ending', `${users.name ?? 'Your coach'} ended "${name}". ${day ? `You keep it until ${day}, and nothing` : 'Nothing'} more is charged.`, '/settings')
    } catch (error) {
      console.error(`Plan ${row.id} was not stopped:`, error)
    }
  }
  const refused = rows.length - stopped
  if (refused === 0) await mark('CANCELLED')
  return { stopped, refused }
}
