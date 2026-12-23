'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { notify } from '@/lib/notify'
import { save } from '@/lib/save'
import type { CoachingState, Offer } from '@/services/coaching/offers'

interface Props {
  trainerId: string
  trainerName: string
  state: CoachingState
  offers: Offer[]
}

const money = (cents: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100)

export function TrainerOffers({ trainerId, trainerName, state: initial, offers }: Props) {
  const [state, setState] = useState(initial)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const ask = async (text: string, key: string) => {
    setBusy(key)
    if (await save('/api/coaching/requests', 'POST', { trainerId, message: text })) {
      setState('pending')
      notify(`Your request is on its way to ${trainerName}.`)
    }
    setBusy(null)
  }

  const pay = async (offer: Offer) => {
    setBusy(offer.id)
    const redirectUrl = window.location.origin + window.location.pathname
    const res = await fetch(
      offer.kind === 'plan' ? '/api/payments/subscribe' : `/api/payments/packages/${offer.id}/checkout`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ redirectUrl, ...(offer.kind === 'plan' && { subscriptionId: offer.id }) }),
      },
    ).catch(() => null)
    const body = await res?.json().catch(() => null)
    if (body?.data?.checkoutUrl) {
      window.location.assign(body.data.checkoutUrl)
      return
    }
    notify(body?.error || 'The payment page could not be opened. Please try again.')
    setBusy(null)
  }

  const offerAction = (offer: Offer) => {
    if (state === 'self') return null
    if (state === 'visitor') return <SignInLink label="Sign in to get this" />
    if (offer.taken) {
      return (
        <p className="text-sm text-gray-600">
          You have this plan. <Link href="/dashboard/settings" className="font-medium text-brand-primary underline">Manage it</Link>
        </p>
      )
    }
    if (offer.payOnline) {
      return (
        <Button disabled={busy !== null} onClick={() => pay(offer)}>
          {busy === offer.id ? 'Opening...' : offer.kind === 'plan' ? 'Subscribe' : 'Buy'}
        </Button>
      )
    }
    if (state === 'coached') {
      return (
        <Button variant="outline" asChild>
          <Link href={`/messages?userId=${trainerId}&prefill=${encodeURIComponent(`Hello, I would like "${offer.name}".`)}`}>Ask for this</Link>
        </Button>
      )
    }
    if (state === 'pending') return <p className="text-sm text-gray-600">Request sent</p>
    return (
      <Button variant="outline" disabled={busy !== null} onClick={() => ask(`I would like "${offer.name}".`, offer.id)}>
        {busy === offer.id ? 'Sending...' : 'Ask for this'}
      </Button>
    )
  }

  return (
    <Card id="coaching" className="mb-6 border-0 p-6 shadow-lg">
      <h2 className="text-xl font-semibold text-brand-primary">Train with {trainerName}</h2>

      {state === 'self' && (
        <p className="mt-2 text-gray-600">
          This is what athletes see. Add plans and packages in{' '}
          <Link href="/dashboard/business" className="font-medium text-brand-primary underline">your business page</Link>.
        </p>
      )}
      {state === 'visitor' && (
        <div className="mt-3 space-y-3">
          <p className="text-gray-600">Massimino is free. Create an account or sign in to ask for coaching.</p>
          <SignInLink label="Ask for coaching" />
        </div>
      )}
      {state === 'coached' && (
        <div className="mt-3 space-y-3">
          <p className="text-gray-600">{trainerName} is your coach.</p>
          <Button asChild>
            <Link href={`/messages?userId=${trainerId}`}><MessageCircle className="mr-2 h-4 w-4" />Message</Link>
          </Button>
        </div>
      )}
      {state === 'pending' && (
        <p role="status" className="mt-2 text-gray-600">
          Your request has been sent. You will get a notification when {trainerName} answers.
        </p>
      )}
      {state === 'none' && (
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void ask(message, 'request')
          }}
        >
          <Textarea
            aria-label="Your message"
            placeholder="What would you like to work on? (optional)"
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <p className="text-sm text-gray-600">If {trainerName} accepts, they can see your workout log.</p>
          <Button type="submit" disabled={busy !== null}>{busy === 'request' ? 'Sending...' : 'Ask for coaching'}</Button>
        </form>
      )}

      {offers.length > 0 && (
        <ul className="mt-6 divide-y border-t">
          {offers.map((offer) => (
            <li key={offer.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="font-semibold text-gray-900">{offer.name}</h3>
                <p className="text-gray-700">{money(offer.price)} <span className="text-sm text-gray-600">{offer.terms}</span></p>
                {offer.description && <p className="mt-1 text-sm text-gray-600">{offer.description}</p>}
                {offer.features.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-sm text-gray-600">
                    {offer.features.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                )}
              </div>
              <div className="shrink-0">{offerAction(offer)}</div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function SignInLink({ label }: { label: string }) {
  return (
    <Button
      onClick={() => window.location.assign(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`)}
    >
      {label}
    </Button>
  )
}
