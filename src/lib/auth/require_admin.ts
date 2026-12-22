import { getServerSession } from 'next-auth'
import { authOptions } from '@/core'

/**
 * First line of every admin server action. Server actions are public endpoints: the
 * check in the admin layout protects the page, not the action behind its buttons.
 */
export async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || session.user.role !== 'ADMIN') throw new Error('Unauthorized')
  return session
}
