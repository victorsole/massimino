import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api';
import { workoutsToCsv } from '@/lib/workout/transfer';
import { exportWorkouts } from '@/services/workout/transfer';

export const dynamic = 'force-dynamic';

/** GET ?zone=Europe/Brussels - every set you logged, as a CSV file. */
export const GET = withAuth(async ({ session }, req) => {
  let zone = req.nextUrl.searchParams.get('zone') ?? 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
  } catch {
    zone = 'UTC';
  }
  return new NextResponse(workoutsToCsv(await exportWorkouts(session.user.id, zone)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="massimino-workouts-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
