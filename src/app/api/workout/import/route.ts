import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { SET_TYPE, type SetKind } from '@/lib/workout/plan';
import { importWorkouts, undoImport } from '@/services/workout/transfer';

export const dynamic = 'force-dynamic';

const kinds = Object.keys(SET_TYPE) as [SetKind, ...SetKind[]];
const text = (max: number) => z.string().trim().max(max).nullable();
const ImportSchema = z.object({
  // The app sends a long history in parts
  workouts: z.array(z.object({
    title: text(100),
    start: z.iso.datetime(),
    day: z.iso.date(),
    minutes: z.number().int().min(1).max(720).nullable(),
    note: text(1000),
    sets: z.array(z.object({
      exercise: z.string().trim().min(1).max(100),
      kind: z.enum(kinds),
      weight: z.number().min(0).max(2000),
      unit: z.enum(['KG', 'LB']),
      reps: z.number().int().min(1).max(1000),
      seconds: z.number().int().min(1).max(86_399).nullable(),
      rpe: z.number().int().min(1).max(10).nullable(),
      form: z.number().int().min(1).max(5).nullable(),
      note: text(500),
    })).min(1).max(300),
  })).min(1).max(20),
});
const UndoSchema = z.object({ ids: z.array(z.string().max(64)).min(1).max(5000) });

/** POST { workouts } - workouts from a file. Those already here are left alone. */
export const POST = withAuth(async ({ session }, req) => {
  const parsed = ImportSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Some workouts in this file could not be read.', 400);
  const tomorrow = Date.now() + 86_400_000;
  if (parsed.data.workouts.some((w) => Date.parse(w.start) > tomorrow)) {
    return fail('VALIDATION_ERROR', 'This file has workouts in the future. Check the dates.', 400);
  }
  return ok(await importWorkouts(session.user.id, parsed.data.workouts));
});

/** DELETE { ids } - take back what was just imported. */
export const DELETE = withAuth(async ({ session }, req) => {
  const parsed = UndoSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Nothing to take back.', 400);
  return ok({ removed: await undoImport(session.user.id, parsed.data.ids) });
});
