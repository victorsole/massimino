import { appUrl } from '@/lib/app-url'

/** The address without its query, when it is a page of this site; null for any other site. */
export function ownUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null
  try {
    const url = new URL(value, appUrl())
    return url.origin === new URL(appUrl()).origin ? url.origin + url.pathname : null
  } catch {
    return null
  }
}
