'use client'

import { useEffect, useState } from 'react'
import { CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { confirmAction, notify } from '@/lib/notify'
import type { MyPlan } from '@/services/payments/my_plans'

const money = (cents: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100)
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** The plans someone pays a coach for, as a card in the settings. Nothing for people without one. */
export function MyPlans() {
  const [plans, setPlans] = useState<MyPlan[]>([])
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/payments/plans', { cache: 'no-store' })
      .then((res) => res.json())
      .then((body) => body.success && setPlans(body.data))
      .catch(() => {})
  }, [])

  const cancel = async (plan: MyPlan) => {
    const sure = await confirmAction(
      `Cancel "${plan.name}"? You keep it until the end of the period you have paid, and nothing is charged after that.`,
      { confirmLabel: 'Cancel the plan', cancelLabel: 'Keep it' },
    )
    if (!sure) return
    setBusy(plan.id)
    const res = await fetch('/api/payments/plans', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: plan.id }),
    }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(null)
    if (!body?.success) {
      notify(body?.error?.message ?? 'Your plan could not be cancelled. Please try again.', 'error')
      return
    }
    // Without a date from Stripe it still ends: never show it as running
    const endsOn = body.data.endsOn ?? new Date().toISOString()
    setPlans((list) => list.map((p) => (p.id === plan.id ? { ...p, endsOn } : p)))
    notify('Your plan is cancelled. Nothing more will be charged.', 'success')
  }

  if (plans.length === 0) return null
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-muted-foreground" aria-hidden />
          <CardTitle>Your paid plans</CardTitle>
        </div>
        <CardDescription>What you pay your coaches</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {plans.map((plan) => (
            <li key={plan.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{plan.name}</p>
                <p className="text-muted-foreground">
                  {plan.trainer} · {money(plan.price)} {plan.terms}
                </p>
                {plan.endsOn ? (
                  <p>Cancelled. It runs until {day(plan.endsOn)}.</p>
                ) : (
                  plan.unpaid && <p className="text-red-700">The last payment did not go through.</p>
                )}
              </div>
              {!plan.endsOn && (
                <Button variant="outline" disabled={busy !== null} aria-label={`Cancel ${plan.name}`} onClick={() => void cancel(plan)}>
                  {busy === plan.id ? 'Cancelling...' : 'Cancel'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
