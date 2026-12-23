import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'

// Pages that only make sense with an account. A visitor signs in first and comes back.
const ACCOUNT_PAGES = ['/workout-log', '/profile', '/messages', '/massichat', '/massiminos', '/meetings', '/settings', '/notifications']
// Joining a programme needs an account; reading it does not
const JOIN_PAGE = /^\/workout-log\/programs\/[^/]+\/join$/
const SESSION_COOKIES = ['__Secure-next-auth.session-token', 'next-auth.session-token']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Redirect authenticated users away from login/signup
  if (pathname === '/login' || pathname === '/signup') {
    const token = await getToken({ req: request })
    if (token) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  // Only the cookie is checked here; every page and route still verifies the session itself
  if ((ACCOUNT_PAGES.includes(pathname) || JOIN_PAGE.test(pathname)) && !SESSION_COOKIES.some((name) => request.cookies.has(name))) {
    const login = new URL('/login', request.url)
    login.searchParams.set('callbackUrl', pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/', '/login', '/signup', '/workout-log', '/profile', '/messages', '/massichat', '/massiminos', '/meetings', '/settings', '/notifications', '/workout-log/programs/:id/join'],
}
