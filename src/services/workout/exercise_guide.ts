import { listExerciseMediaDB, prisma } from '@/core/database';
import { exerciseImageUrl } from '@/lib/exercise-image';
import { sortMedia, toSteps, type Guide } from '@/lib/workout/guide';

/** Everything the library knows about doing an exercise. The viewer also sees their own media that waits for approval. */
export async function exerciseGuide(id: string, viewerId?: string): Promise<Guide | null> {
  const [exercise, media] = await Promise.all([
    prisma.exercises.findFirst({
      where: { id, isActive: true },
      select: { name: true, instructions: true, formCues: true, commonMistakes: true, safetyNotes: true, imageUrl: true, videoUrl: true },
    }),
    listExerciseMediaDB(id, { kind: 'global', ...(viewerId && { userId: viewerId }) }),
  ]);
  if (!exercise) return null;
  const all = [
    ...media.map((m) => ({ id: m.id, url: m.url, title: m.title })),
    ...[exercise.imageUrl, exercise.videoUrl].filter((url): url is string => Boolean(url)).map((url) => ({ id: url, url, title: null })),
  ];
  return {
    name: exercise.name,
    steps: toSteps(exercise.instructions),
    tips: exercise.formCues,
    mistakes: exercise.commonMistakes,
    safety: exercise.safetyNotes,
    ...sortMedia(all.map((m) => ({ ...m, url: exerciseImageUrl(m.url) ?? m.url }))),
  };
}
