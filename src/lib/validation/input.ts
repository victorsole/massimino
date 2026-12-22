import { z, ZodError } from 'zod';

type WithoutDefault<T> = T extends z.ZodDefault<infer Inner> ? Inner : T;

/**
 * The same fields, all optional and without their default values, for updates.
 *
 * `.partial()` keeps the defaults, so changing only the name of an exercise would also
 * set its difficulty back to "BEGINNER". An update must touch what was sent and no more.
 */
export function forUpdate<Shape extends z.ZodRawShape>(schema: z.ZodObject<Shape>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => {
      const inner = field instanceof z.ZodDefault ? field.unwrap() : field;
      return [key, z.optional(inner as z.ZodType)];
    })
  );
  return z.object(shape as unknown as { [K in keyof Shape]: z.ZodOptional<WithoutDefault<Shape[K]> & z.ZodType> });
}

/** True when what was sent is wrong (a 400), not when something of ours failed (a 500). */
export function isInvalidInput(error: unknown): error is ZodError {
  return error instanceof ZodError;
}

/** The first thing wrong with what was sent, in one sentence. */
export function inputProblem(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Please check what you entered.';
  const field = issue.path.filter((part) => typeof part === 'string').pop();
  return issue.message.startsWith('Invalid input') && field ? `Please check "${String(field)}".` : issue.message;
}
