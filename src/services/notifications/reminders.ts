import type { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { prisma } from '@/core/database/client';
import { dayIn, nextReminder, type Reminder } from '@/lib/reminder_time';
import { deliver } from '@/services/notifications/push';
import { currentDay } from '@/services/workout/today';

/**
 * A reminder is one waiting line in push_notifications: scheduledAt says when, data says which
 * days. When it is due it becomes an ordinary notification and the next one starts waiting.
 */
const WAITING = { type: 'WORKOUT_REMINDER', status: 'PENDING', scheduledAt: { not: null } } as const;
// After a pause of the scheduler, a morning reminder in the evening helps nobody
const TOO_LATE_MS = 3 * 3600_000;

const waitingRow = (userId: string, reminder: Reminder, at: Date) => ({
  id: randomUUID(), userId, type: 'WORKOUT_REMINDER' as const, title: 'Time to train', body: 'Your workout is waiting.', scheduledAt: at,
  data: reminder as unknown as Prisma.InputJsonObject,
});

export async function getReminder(userId: string): Promise<Reminder | null> {
  const row = await prisma.push_notifications.findFirst({ where: { userId, ...WAITING }, select: { data: true } });
  if (!row) return null;
  const { days, time, timeZone } = row.data as unknown as Reminder;
  return { days, time, timeZone };
}

/** Replaces the reminder; without days there is none. */
export async function setReminder(userId: string, reminder: Reminder): Promise<void> {
  const at = nextReminder(reminder, new Date());
  await prisma.$transaction([
    prisma.push_notifications.deleteMany({ where: { userId, ...WAITING } }),
    ...(at ? [prisma.push_notifications.create({ data: waitingRow(userId, reminder, at) })] : []),
  ]);
}

/** What to say, or null when there is nothing to remind of. */
async function reminderText(userId: string, { timeZone }: Reminder, now: Date): Promise<string | null> {
  const today = dayIn(now, timeZone);
  const trained = await prisma.workout_sessions.findFirst({
    where: { userId, isComplete: true, date: new Date(today) },
    select: { id: true },
  });
  if (trained) return null;
  const plan = await currentDay(userId).catch(() => null);
  if (!plan) return 'Your workout is waiting.';
  // The days are the person's own choice: on a rest day of the programme, say what comes next
  const next = plan.day.restDay ? plan.day.nextDay : plan.day;
  return next ? `Next up: ${next.title} (${plan.name}).` : 'Your workout is waiting.';
}

/** Sends everything that is due. Two runs at once are safe: each line is taken once. */
export async function sendDue(now = new Date()): Promise<{ sent: number; skipped: number }> {
  const due = await prisma.push_notifications.findMany({
    where: { status: 'PENDING', scheduledAt: { lte: now } },
    orderBy: { scheduledAt: 'asc' },
    take: 500,
    include: { users: { select: { status: true } } },
  });
  const ready: string[] = [];
  let skipped = 0;
  for (const row of due) {
    try {
      const isReminder = row.type === 'WORKOUT_REMINDER';
      const reminder = row.data as unknown as Reminder;
      const active = row.users.status === 'ACTIVE';
      const next = isReminder && active ? nextReminder(reminder, now) : null;
      const late = now.getTime() - row.scheduledAt!.getTime() > TOO_LATE_MS;
      const body = !isReminder ? row.body : active && !late ? await reminderText(row.userId, reminder, now) : null;
      const taken = await prisma.$transaction(async (tx) => {
        const { count } = await tx.push_notifications.updateMany({
          where: { id: row.id, status: 'PENDING' },
          data: { status: 'SENT', sentAt: now, createdAt: now, ...(isReminder && { body: body ?? row.body, data: { page: '/workout-log' } }) },
        });
        if (count === 0) return false;
        if (next) await tx.push_notifications.create({ data: waitingRow(row.userId, reminder, next) });
        if (body === null || !active) await tx.push_notifications.delete({ where: { id: row.id } });
        return true;
      });
      if (!taken) continue;
      if (body !== null && active) ready.push(row.id);
      else skipped++;
    } catch (error) {
      // One bad line must not stop the others
      console.error('A scheduled notification was not sent:', row.id, error);
    }
  }
  await deliver(ready);
  return { sent: ready.length, skipped };
}
