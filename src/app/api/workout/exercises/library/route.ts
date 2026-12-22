import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { ok } from '@/lib/api';
import { libraryFor } from '@/services/workout/library';

export const dynamic = 'force-dynamic';

/** GET - the whole library in a short form, to choose an exercise from. */
export async function GET() {
  const session = await getServerSession(authOptions);
  return ok(
    { exercises: await libraryFor(session?.user?.id ?? null) },
    { headers: { 'Cache-Control': 'private, max-age=300', Vary: 'Cookie' } }
  );
}
