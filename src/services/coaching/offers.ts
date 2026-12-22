import { prisma } from '@/core/database'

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
}

export type CoachingState = 'visitor' | 'self' | 'none' | 'pending' | 'coached'

const EVERY: Record<string, string> = { WEEKLY: 'per week', MONTHLY: 'per month', QUARTERLY: 'every 3 months', YEARLY: 'per year' }

/** What a coach sells: the active plans and packages, with the cheapest first. */
export async function trainerOffers(trainerId: string): Promise<Offer[]> {
  const where = { trainerId, status: 'ACTIVE' as const }
  const [profile, plans, packages] = await Promise.all([
    prisma.trainer_profiles.findUnique({ where: { userId: trainerId }, select: { businessAddress: true } }),
    prisma.trainer_subscriptions.findMany({ where, orderBy: { price: 'asc' } }),
    prisma.package_deals.findMany({ where, orderBy: { price: 'asc' } }),
  ])
  const stripe = Boolean((profile?.businessAddress as { stripeAccountId?: string } | null)?.stripeAccountId)
  return [
    ...plans.map((p) => ({
      id: p.id, kind: 'plan' as const, name: p.name, description: p.description, price: p.price, features: p.features,
      terms: EVERY[p.interval.toUpperCase()] ?? p.interval.toLowerCase(),
      payOnline: stripe && Boolean(p.molliePriceId),
    })),
    ...packages.map((p) => ({
      id: p.id, kind: 'package' as const, name: p.name, description: p.description, price: p.price, features: p.features,
      terms: `${p.sessionsIncluded} ${p.sessionsIncluded === 1 ? 'session' : 'sessions'}, valid ${p.validityDays} days`,
      payOnline: stripe,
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
