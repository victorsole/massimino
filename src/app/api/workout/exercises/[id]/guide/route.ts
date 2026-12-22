import { getServerSession } from 'next-auth';
import type { NextRequest } from 'next/server';
import { authOptions } from '@/core';
import { fail, ok } from '@/lib/api';
import { exerciseGuide } from '@/services/workout/exercise_guide';

/** How to do an exercise of the library. Open to everyone, like the library itself. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, session] = await Promise.all([params, getServerSession(authOptions)]);
  const guide = await exerciseGuide(id, session?.user?.id);
  return guide ? ok(guide) : fail('NOT_FOUND', 'This exercise is not in the library', 404);
}
