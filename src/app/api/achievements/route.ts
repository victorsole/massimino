import { prisma } from '@/core/database';
import { ok, withAuth } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** GET /api/achievements?ids=a,b - details of achievements the signed-in user has unlocked. */
export const GET = withAuth(async ({ session }, req) => {
  const ids = (new URL(req.url).searchParams.get('ids') ?? '').split(',').filter(Boolean).slice(0, 50);
  const unlocked = await prisma.user_achievements.findMany({
    where: { userId: session.user.id, ...(ids.length > 0 && { achievementId: { in: ids } }) },
    orderBy: { unlockedAt: 'desc' },
    include: { achievements: true },
  });
  return ok({ achievements: unlocked.map((u) => u.achievements) });
});
