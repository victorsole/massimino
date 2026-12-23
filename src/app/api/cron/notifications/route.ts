// GET /api/cron/notifications
// Every 15 minutes: training reminders and notifications planned for later.
// Requires `Authorization: Bearer ${CRON_SECRET}` (Vercel sends it when CRON_SECRET is set;
// on other hosts the scheduler must send it).
import type { NextRequest } from 'next/server'
import { ok, fail } from '@/lib/api'
import { sendDue } from '@/services/notifications/reminders'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return fail('INTERNAL', 'CRON_SECRET is not configured.', 503)
  if (request.headers.get('authorization') !== `Bearer ${secret}`) return fail('AUTH_REQUIRED', 'Not authorised.', 401)
  return ok(await sendDue())
}
