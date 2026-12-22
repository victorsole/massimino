import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIdentifier, RATE_LIMITS } from '@/lib/rate-limit'
import { confirmEmailChange } from '@/services/auth/email_change'

export const dynamic = 'force-dynamic'

/** The link sent to a new email address. Ends on the profile page with a message. */
export async function GET(request: NextRequest) {
  const allowed = checkRateLimit(`email-change:${getClientIdentifier(request)}`, RATE_LIMITS.auth).success
  const token = request.nextUrl.searchParams.get('token')
  const result = allowed && token ? await confirmEmailChange(token).catch(() => 'invalid') : 'invalid'
  return NextResponse.redirect(new URL(`/profile?email_change=${result}`, request.url))
}
