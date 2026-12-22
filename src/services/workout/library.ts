import crypto from 'crypto';
import { prisma } from '@/core/database/client';

/**
 * An exercise that is not in the library is logged under its own name: the app sends
 * "name:Tandem stance hold" where the id would go.
 */
export const NAME_PREFIX = 'name:';

/** The id of an exercise the app sent. Null when there is no such exercise. */
export async function findExerciseId(sent: string): Promise<string | null> {
  if (!sent.startsWith(NAME_PREFIX)) return sent;
  const name = sent.slice(NAME_PREFIX.length).trim();
  const found = await prisma.exercises.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    // The library goes before a name somebody typed
    orderBy: { isActive: 'desc' },
    select: { id: true },
  });
  return found?.id ?? null;
}

/**
 * The same, creating the exercise when nobody has used that name yet. It stays out of the
 * library (isActive: false), so only the people who log it see it.
 */
export async function exerciseIdFor(sent: string): Promise<string> {
  const found = await findExerciseId(sent);
  if (found) return found;
  const name = sent.slice(NAME_PREFIX.length).trim();
  if (!name || name.length > 100) throw new Error('The name of an exercise can have up to 100 characters');
  try {
    const created = await prisma.exercises.create({
      data: {
        id: crypto.randomUUID(),
        name,
        category: 'other',
        muscleGroups: [],
        equipment: [],
        isActive: false,
        isCustom: true,
        updatedAt: new Date(),
      },
      select: { id: true },
    });
    return created.id;
  } catch (error) {
    // Two people used the same new name at the same moment
    const now = await findExerciseId(sent);
    if (now) return now;
    throw error;
  }
}

export interface LibraryExercise {
  id: string;
  name: string;
  muscles: string[];
  equipment: string[];
  image: string | null;
  /** The last day this person did it, YYYY-MM-DD. */
  lastDone: string | null;
}

/** Every exercise a person can choose, with only what a list needs. Theirs are included. */
export async function libraryFor(userId: string | null): Promise<LibraryExercise[]> {
  const [rows, mine, done] = await Promise.all([
    prisma.exercises.findMany({
      where: userId
        ? { OR: [{ isActive: true }, { isActive: false, workout_log_entries: { some: { userId } } }] }
        : { isActive: true },
      select: { id: true, name: true, muscleGroups: true, equipment: true, imageUrl: true },
      orderBy: { name: 'asc' },
    }),
    // The exercises they wrote in their own library
    userId
      ? prisma.user_exercises.findMany({
          where: { userId, isActive: true, baseExerciseId: null },
          select: { name: true, muscleGroups: true, equipment: true },
        })
      : null,
    userId
      ? prisma.workout_log_entries.groupBy({ by: ['exerciseId'], where: { userId }, _max: { date: true } })
      : null,
  ]);
  const lastDone = new Map(done?.map((d) => [d.exerciseId, d._max.date?.toISOString().slice(0, 10) ?? null] as const));
  const names = new Set(rows.map((e) => e.name.toLowerCase()));
  return [
    ...rows.map((e) => ({
      id: e.id, name: e.name, muscles: e.muscleGroups, equipment: e.equipment, image: e.imageUrl, lastDone: lastDone.get(e.id) ?? null,
    })),
    ...(mine ?? [])
      .filter((e) => !names.has(e.name.toLowerCase()))
      .map((e) => ({
        id: `${NAME_PREFIX}${e.name}`, name: e.name, muscles: e.muscleGroups, equipment: e.equipment, image: null, lastDone: null,
      })),
  ];
}
