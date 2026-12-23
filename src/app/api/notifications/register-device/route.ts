import { z } from 'zod';
import { prisma } from '@/core/database';
import { fail, ok, withAuth } from '@/lib/api';
import { pushKeys, subscriptionSchema } from '@/services/notifications/push';

export const dynamic = 'force-dynamic';

// More than anyone has; the oldest go first
const MAX_DEVICES = 10;

/** GET - the public key a browser needs to subscribe. */
export const GET = withAuth(async () => {
  const keys = pushKeys();
  return keys ? ok({ publicKey: keys.publicKey }) : fail('INTERNAL', 'Notifications are not set up.', 503);
});

/** POST - send notifications to this browser too. */
export const POST = withAuth(async ({ session }, req) => {
  const parsed = z.object({ subscription: subscriptionSchema }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'This browser cannot receive notifications', 400);
  const token = JSON.stringify(parsed.data.subscription);
  const userId = session.user.id;
  // A shared browser belongs to whoever turned notifications on last
  await prisma.device_tokens.upsert({
    where: { token },
    create: { id: crypto.randomUUID(), userId, token, platform: 'WEB' },
    update: { userId, isActive: true, lastUsed: new Date() },
  });
  const extra = await prisma.device_tokens.findMany({ where: { userId }, orderBy: { lastUsed: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
  if (extra.length) await prisma.device_tokens.deleteMany({ where: { id: { in: extra.map(({ id }) => id) } } });
  return ok({ registered: true });
});

/** DELETE - stop sending to this browser. */
export const DELETE = withAuth(async ({ session }, req) => {
  const parsed = z.object({ endpoint: z.string().min(1) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Device required', 400);
  await prisma.device_tokens.deleteMany({ where: { userId: session.user.id, token: { contains: JSON.stringify(parsed.data.endpoint) } } });
  return ok({ registered: false });
});
