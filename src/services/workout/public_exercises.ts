import { cache } from 'react';
import { prisma } from '@/core/database/client';
import { exerciseName, isFullGuide } from '@/lib/exercise_page';

// Only exercises in the public domain have a page of their own, the same rule as the public API.
const OPEN = { source: 'FREE_EXERCISE_DB', isActive: true, isCustom: false, slug: { not: null } } as const;
const FIELDS = {
  id: true, name: true, slug: true, muscleGroups: true, equipment: true, difficulty: true, instructions: true, imageUrl: true, updatedAt: true,
} as const;

export interface PublicExercise {
  id: string;
  name: string;
  slug: string;
  muscles: string[];
  equipment: string[];
  level: string;
  instructions: string;
  image: string | null;
  /** A full guide: search engines are asked to list it. */
  full: boolean;
  updatedAt: Date;
}

const present = (row: { [K in keyof typeof FIELDS]: any }): PublicExercise => ({
  id: row.id,
  name: exerciseName(row.name),
  slug: row.slug,
  muscles: row.muscleGroups.map((m: string) => m.toLowerCase()),
  equipment: row.equipment,
  level: row.difficulty.charAt(0) + row.difficulty.slice(1).toLowerCase(),
  instructions: row.instructions ?? '',
  image: row.imageUrl,
  full: isFullGuide(row.instructions),
  updatedAt: row.updatedAt,
});

export const publicExercise = cache(async (slug: string): Promise<PublicExercise | null> => {
  const row = await prisma.exercises.findFirst({ where: { ...OPEN, slug }, select: FIELDS });
  return row && present(row);
});

/** All of them, or the ones that work one muscle first. The first muscle in the list is the main one. */
export const publicExercises = cache(async (muscle?: string): Promise<PublicExercise[]> => {
  const rows = await prisma.exercises.findMany({
    where: { ...OPEN, ...(muscle && { muscleGroups: { has: muscle } }) },
    select: FIELDS,
    orderBy: { name: 'asc' },
  });
  return rows.map(present).filter((e) => !muscle || e.muscles[0] === muscle);
});

/** The ones among these that have a page with a full guide. */
export async function guidesFor(ids: string[]): Promise<{ name: string; slug: string }[]> {
  const rows = await prisma.exercises.findMany({
    where: { ...OPEN, id: { in: [...new Set(ids)] } },
    select: { name: true, slug: true, instructions: true },
    orderBy: { name: 'asc' },
  });
  return rows.filter((row) => isFullGuide(row.instructions)).map((row) => ({ name: exerciseName(row.name), slug: row.slug! }));
}
