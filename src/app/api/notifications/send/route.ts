import { z } from 'zod';
import { prisma } from '@/core/database';
import { fail, ok, withAuth } from '@/lib/api';
import { tell } from '@/services/notifications/tell';

const message = z.object({
  userIds: z.array(z.string()).min(1).max(1000),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(300),
  page: z.string().max(300).regex(/^\/(?![/\\])/).optional(),
});

/** POST - an administrator writes to people: in the bell and on their devices. */
export const POST = withAuth(async ({ session }, req) => {
  // Free text to anyone's phone: administrators only
  if (session.user.role !== 'ADMIN') return fail('FORBIDDEN', 'Only administrators can send notifications', 403);
  const parsed = message.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'People, a title and a text are required', 400);
  const { userIds, title, body, page } = parsed.data;
  const people = await prisma.users.findMany({ where: { id: { in: userIds }, status: 'ACTIVE' }, select: { id: true } });
  await tell(people.map(({ id }) => ({ userId: id, title, body, data: page ? { page } : undefined })));
  return ok({ sent: people.length });
});
