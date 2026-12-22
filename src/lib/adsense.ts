/** AdSense publisher ID. Public by design: it is in the page source and in public/ads.txt. */
export const ADSENSE_CLIENT_ID = 'ca-pub-8238362660579323'

// Exact paths where ads may run: public pages with editorial content. Everything else
// stays ad-free by default: sign-in, forms, messages, workout and health data, profiles.
const AD_PATHS = new Set([
  '/',
  '/exercises',
  '/fitness-intelligence',
  '/safety',
  '/developers',
  '/mcp',
])

export function adsAllowedOn(pathname: string | null): boolean {
  return pathname !== null && AD_PATHS.has(pathname)
}
