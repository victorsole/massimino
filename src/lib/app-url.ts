/** This deployment's public address, without a final slash, for links in emails. */
export function appUrl(): string {
  return (process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://massimino.fitness').replace(/\/$/, '')
}
