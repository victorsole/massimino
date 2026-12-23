import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { isTimeZone } from '@/lib/reminder_time';
import { getReminder, setReminder } from '@/services/notifications/reminders';

export const dynamic = 'force-dynamic';

const reminder = z.object({
  days: z.array(z.number().int().min(1).max(7)).max(7).transform((days) => [...new Set(days)].sort()),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timeZone: z.string().max(60).refine(isTimeZone),
});

/** GET - your training reminder, or null. */
export const GET = withAuth(async ({ session }) => ok({ reminder: await getReminder(session.user.id) }));

/** PUT - the days and the time. No days: no reminder. */
export const PUT = withAuth(async ({ session }, req) => {
  const parsed = reminder.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Choose the days and a time', 400);
  await setReminder(session.user.id, parsed.data);
  return ok({ reminder: parsed.data.days.length ? parsed.data : null });
});
