// Search engines hear about a public page when it appears, changes or goes away.
// Ask before saving, tell after saving:
//   const tell = await watchProfile(userId);  ...save...  tell();
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/core/database/client';
import { bioProfileUrl } from '@/lib/bio-url';
import { exercisePath, isFullGuide } from '@/lib/exercise_page';
import { notifyIndexNow } from '@/lib/indexnow';

// Written out: the address in the environment may be another host, which the engines refuse
const SITE = 'https://massimino.fitness';

/** Trainers whose profile search engines may list: the site map uses the same rule. */
export const LISTED_TRAINER = {
  massiminoUsername: { not: null },
  trainerVerified: true,
  status: 'ACTIVE',
  profileVisibility: 'PUBLIC',
  // Same rule as effectiveVisibility(): the stricter of the two settings wins
  OR: [{ safety_settings: null }, { safety_settings: { profileVisibility: 'PUBLIC' } }],
} satisfies Prisma.usersWhereInput;

// News for search engines must never stop someone from saving
const unread = (error: unknown): never[] => {
  console.warn('Search news: pages not read', error);
  return [];
};

/** Sends once the answer has gone out, so nobody waits for the search engines. */
function announce(pages: () => Promise<string[]>): void {
  try {
    after(async () => notifyIndexNow(await pages()));
  } catch (error) {
    // after() throws outside a request
    console.warn('Search news: not sent', error);
  }
}

export async function watchProfile(userId: string) {
  const read = async (): Promise<string[]> => {
    try {
      const trainer = await prisma.users.findFirst({ where: { ...LISTED_TRAINER, id: userId }, select: { massiminoUsername: true } });
      return trainer?.massiminoUsername ? [bioProfileUrl(trainer.massiminoUsername)] : [];
    } catch (error) {
      return unread(error);
    }
  };
  const before = await read();
  /** onlyIfListed: the text did not change, so it is only news when the page appeared or went away. */
  return ({ onlyIfListed = false } = {}): void => {
    announce(async () => {
      const now = await read();
      return onlyIfListed
        ? [...before.filter((url) => !now.includes(url)), ...now.filter((url) => !before.includes(url))]
        : [...before, ...now];
    });
  };
}

export async function watchExercises(ids: string[]) {
  const read = async () => {
    try {
      const rows = await prisma.exercises.findMany({
        where: { id: { in: ids }, source: 'FREE_EXERCISE_DB', isCustom: false, slug: { not: null } },
        // Everything the public page shows: a change in anything else is not news
        select: { id: true, slug: true, name: true, muscleGroups: true, equipment: true, difficulty: true, instructions: true, imageUrl: true, isActive: true },
      });
      return new Map(rows.map((row) => [row.id, row]));
    } catch (error) {
      unread(error);
      return null;
    }
  };
  const before = await read();
  /** Await it: the cached pages must be dropped before the engines are asked to come. */
  return async (): Promise<void> => {
    const now = await read();
    if (!before || !now) return;
    // Old and new: a new name gives a new address and leaves the old one empty
    const changed = [...new Set([...before.keys(), ...now.keys()])]
      .filter((id) => JSON.stringify(before.get(id)) !== JSON.stringify(now.get(id)))
      .flatMap((id) => [before.get(id), now.get(id)].filter((row) => row !== undefined));
    if (!changed.length) return;
    try {
      // Not inside after(): Next applies what is revalidated there only when the whole callback has ended
      for (const slug of new Set(changed.map((row) => row.slug!))) revalidatePath(exercisePath(slug));
      revalidatePath('/exercises/muscles/[muscle]', 'page');
    } catch (error) {
      console.warn('Search news: pages not refreshed', error);
    }
    const urls = changed.filter((row) => row.isActive && isFullGuide(row.instructions)).map((row) => `${SITE}${exercisePath(row.slug!)}`);
    if (urls.length) announce(async () => urls);
  };
}
