import { prisma } from '@/core/database'
import { myPlans, terms, type MyPlan } from '@/services/payments/my_plans'

export interface Offer {
  id: string
  kind: 'plan' | 'package'
  name: string
  description: string | null
  /** In cents, as Stripe counts them */
  price: number
  terms: string
  features: string[]
  /** False when the coach has no Stripe account yet: people ask for it instead */
  payOnline: boolean
  /** The person looking already pays for this plan */
  taken: boolean
}

export type CoachingState = 'visitor' | 'self' | 'none' | 'pending' | 'coached'

/** What a coach sells: the active plans and packages, with the cheapest first. */
export async function trainerOffers(trainerId: string, viewerId?: string): Promise<Offer[]> {
  const where = { trainerId, status: 'ACTIVE' as const }
  const [profile, plans, packages, mine] = await Promise.all([
    prisma.trainer_profiles.findUnique({ where: { userId: trainerId }, select: { businessAddress: true } }),
    prisma.trainer_subscriptions.findMany({ where, orderBy: { price: 'asc' } }),
    prisma.package_deals.findMany({ where, orderBy: { price: 'asc' } }),
    viewerId ? myPlans(viewerId) : ([] as MyPlan[]),
  ])
  const stripe = Boolean((profile?.businessAddress as { stripeAccountId?: string } | null)?.stripeAccountId)
  return [
    ...plans.map((p) => ({
      id: p.id, kind: 'plan' as const, name: p.name, description: p.description, price: p.price, features: p.features,
      terms: terms(p.interval),
      payOnline: stripe && Boolean(p.molliePriceId),
      taken: mine.some((plan) => plan.planId === p.id),
    })),
    ...packages.map((p) => ({
      id: p.id, kind: 'package' as const, name: p.name, description: p.description, price: p.price, features: p.features,
      terms: `${p.sessionsIncluded} ${p.sessionsIncluded === 1 ? 'session' : 'sessions'}, valid ${p.validityDays} days`,
      payOnline: stripe,
      taken: false,
    })),
  ]
}

/** Where the person looking at a coach's page stands with that coach. */
export async function coachingState(viewerId: string | undefined, trainerId: string): Promise<CoachingState> {
  if (!viewerId) return 'visitor'
  if (viewerId === trainerId) return 'self'
  const [link, request] = await Promise.all([
    prisma.trainer_clients.findFirst({
      where: { clientId: viewerId, status: 'ACTIVE', trainer_profiles: { userId: trainerId } },
      select: { id: true },
    }),
    prisma.coaching_requests.findUnique({
      where: { athleteId_trainerId: { athleteId: viewerId, trainerId } },
      select: { status: true },
    }),
  ])
  if (link) return 'coached'
  return request?.status === 'PENDING' ? 'pending' : 'none'
}
