import { notify } from '@/lib/notify'

/**
 * Send a change and tell the person if it did not work. Resolves to true when it was saved.
 * A visitor who is not signed in goes to the sign-in page and comes back.
 */
export async function save(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<boolean> {
  const res = await fetch(url, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null)
  if (res?.ok) return true
  if (res?.status === 401) {
    window.location.assign(`/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`)
    return false
  }
  const error = (await res?.json().catch(() => null))?.error
  const reason = error?.message ?? error
  notify(typeof reason === 'string' ? reason : 'This could not be saved. Please try again.')
  return false
}
