import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  trainer_subscription_active: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  trainer_subscriptions: { update: vi.fn() },
  trainer_profiles: { findUnique: vi.fn() },
  push_notifications: { createMany: vi.fn(), findMany: vi.fn() },
}))
const stripe = vi.hoisted(() => ({ cancelStripeSubscription: vi.fn() }))
vi.mock('@/core/database/client', () => ({ prisma: db }))
vi.mock('@/core/database', () => ({ prisma: db }))
vi.mock('@/core/integrations/stripe', () => stripe)

import { cancelMyPlan, endPlan } from './my_plans'

const running = {
  id: 'p1', clientId: 'ana', endDate: null, mollieSubscriptionId: 'sub_1',
  trainer_subscriptions: { name: 'Monthly', trainerId: 'coach', users: { name: 'Bea' } }, users: { name: 'Ana' },
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.trainer_subscription_active.findFirst.mockResolvedValue(running)
  db.trainer_subscription_active.update.mockResolvedValue({})
  db.trainer_profiles.findUnique.mockResolvedValue({ businessAddress: { stripeAccountId: 'acct_1' } })
  db.push_notifications.createMany.mockResolvedValue({})
  db.push_notifications.findMany.mockResolvedValue([])
  stripe.cancelStripeSubscription.mockResolvedValue({ cancel_at: 1798761600 })
})

describe('cancelling a paid plan', () => {
  it('stops it in Stripe at the end of the period, notes the day and tells the coach', async () => {
    expect(await cancelMyPlan('ana', 'p1')).toEqual({ endsOn: '2027-01-01T00:00:00.000Z' })
    expect(stripe.cancelStripeSubscription).toHaveBeenCalledWith('sub_1', 'acct_1')
    expect(db.trainer_subscription_active.findFirst.mock.calls[0]![0].where).toMatchObject({ id: 'p1', clientId: 'ana' })
    expect(db.push_notifications.createMany.mock.calls[0]![0].data[0].userId).toBe('coach')
  })
  it('never says cancelled when Stripe refuses', async () => {
    stripe.cancelStripeSubscription.mockRejectedValue(new Error('no'))
    await expect(cancelMyPlan('ana', 'p1')).rejects.toThrow()
    expect(db.trainer_subscription_active.update).not.toHaveBeenCalled()
  })
  it('never says it failed once Stripe has stopped it', async () => {
    db.trainer_subscription_active.update.mockRejectedValue(new Error('database away'))
    db.push_notifications.createMany.mockRejectedValue(new Error('database away'))
    expect(await cancelMyPlan('ana', 'p1')).toEqual({ endsOn: '2027-01-01T00:00:00.000Z' })
  })
  it('does nothing twice, and nothing to a plan of someone else', async () => {
    db.trainer_subscription_active.findFirst.mockResolvedValue({ ...running, endDate: new Date('2027-01-01') })
    await cancelMyPlan('ana', 'p1')
    db.trainer_subscription_active.findFirst.mockResolvedValue(null)
    expect(await cancelMyPlan('ben', 'p1')).toBeNull()
    expect(stripe.cancelStripeSubscription).not.toHaveBeenCalled()
  })
})

describe('a coach ends a plan', () => {
  const states = () => db.trainer_subscriptions.update.mock.calls.map(([call]) => call.data.status)

  it('stops every payment, tells who pays, and only then counts as ended', async () => {
    db.trainer_subscription_active.findMany.mockResolvedValue([running, { ...running, id: 'p2', clientId: 'ben', mollieSubscriptionId: 'sub_2' }])
    expect(await endPlan('plan')).toEqual({ stopped: 2, refused: 0 })
    expect(states()).toEqual(['PAUSED', 'CANCELLED'])
    expect(db.trainer_subscription_active.findMany.mock.calls[0]![0].where.status.in).toContain('PAST_DUE')
    expect(db.push_notifications.createMany.mock.calls.map(([call]) => call.data[0].userId)).toEqual(['ana', 'ben'])
    expect(db.push_notifications.createMany.mock.calls[0]![0].data[0].body).toBe('Bea ended "Monthly". You keep it until 1 January 2027, and nothing more is charged.')
  })
  it('goes on with the others when Stripe refuses one, and stays open to try again', async () => {
    db.trainer_subscription_active.findMany.mockResolvedValue([running, { ...running, id: 'p2', clientId: 'ben' }])
    stripe.cancelStripeSubscription.mockRejectedValueOnce(new Error('no'))
    expect(await endPlan('plan')).toEqual({ stopped: 1, refused: 1 })
    expect(states()).toEqual(['PAUSED'])
    expect(db.push_notifications.createMany).toHaveBeenCalledTimes(1)
  })
  it('ends at once what was never charged through Stripe', async () => {
    db.trainer_subscription_active.findMany.mockResolvedValue([{ ...running, mollieSubscriptionId: null }])
    expect(await endPlan('plan')).toEqual({ stopped: 1, refused: 0 })
    expect(stripe.cancelStripeSubscription).not.toHaveBeenCalled()
    expect(db.trainer_subscription_active.update.mock.calls[0]![0].data.status).toBe('CANCELLED')
  })
})
