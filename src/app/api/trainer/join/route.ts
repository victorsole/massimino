import { prisma } from '@/core/database'
import { ok, withAuth } from '@/lib/api'
import { becomeTrainer } from '@/services/trainer/become_trainer'

/** One step, no waiting: the signed-in person becomes a trainer. */
export const POST = withAuth(async ({ session }) => {
  await prisma.$transaction((tx) => becomeTrainer(tx, session.user.id))
  return ok({ role: session.user.role === 'ADMIN' ? 'ADMIN' : 'TRAINER' })
})
