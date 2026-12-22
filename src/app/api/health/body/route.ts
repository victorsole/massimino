import { z } from 'zod';
import { fail, ok, withAuth } from '@/lib/api';
import { BODY_MEASURES, bodyProblem, type BodyMeasure } from '@/lib/body';
import { bodyOf, deleteBody, saveBody, saveWeightGoal } from '@/services/health/body';

export const dynamic = 'force-dynamic';

const measures = Object.keys(BODY_MEASURES) as [BodyMeasure, ...BodyMeasure[]];
const BodySchema = z.union([
  // Kilograms, per cent and centimetres
  z.object({ day: z.iso.date(), values: z.partialRecord(z.enum(measures), z.number()) }),
  z.object({ goal: z.number().nullable() }),
]);

/** GET - everything you measured, and your goal. */
export const GET = withAuth(async ({ session }) => ok(await bodyOf(session.user.id)));

/** POST { day, values: { weight: 78.4, waist: 84 } } or { goal: 75 } */
export const POST = withAuth(async ({ session }, req) => {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Enter a day and at least one measurement.', 400);
  if ('goal' in parsed.data) {
    const { goal } = parsed.data;
    const problem = goal === null ? null : bodyProblem('weight', goal);
    if (problem) return fail('VALIDATION_ERROR', problem, 400);
    await saveWeightGoal(session.user.id, goal);
    return ok(await bodyOf(session.user.id));
  }
  const { day, values } = parsed.data;
  const entries = Object.entries(values) as [BodyMeasure, number][];
  if (entries.length === 0) return fail('VALIDATION_ERROR', 'Enter at least one measurement.', 400);
  // A day ahead is allowed: it is already tomorrow in New Zealand
  if (Date.parse(day) > Date.now() + 86_400_000) return fail('VALIDATION_ERROR', 'The day cannot be in the future.', 400);
  const problem = entries.map(([measure, value]) => bodyProblem(measure, value)).find(Boolean);
  if (problem) return fail('VALIDATION_ERROR', problem, 400);
  await saveBody(session.user.id, day, values);
  return ok(await bodyOf(session.user.id));
});

/** DELETE ?id= */
export const DELETE = withAuth(async ({ session }, req) => {
  const id = req.nextUrl.searchParams.get('id');
  if (!id || !(await deleteBody(session.user.id, id))) return fail('NOT_FOUND', 'Entry not found.', 404);
  return ok(await bodyOf(session.user.id));
});
