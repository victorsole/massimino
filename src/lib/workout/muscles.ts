import { areaTerms, muscleTerms } from '@/lib/vocabulary/terms';

/** The library names muscles in many ways ("Quads", "quadriceps", "Upper Back"): one short list for charts and filters. */
export const MUSCLES = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
  'Core', 'Lower back', 'Glutes', 'Quads', 'Hamstrings', 'Calves',
] as const;

export type Muscle = (typeof MUSCLES)[number];

/** Where each group of the vocabulary is counted. A muscle is counted with the nearest group above it. */
const CHART: Record<string, Muscle> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', core: 'Core',
  'lower-back': 'Lower back', glutes: 'Glutes', abductors: 'Glutes', piriformis: 'Glutes', quadriceps: 'Quads', 'hip-flexors': 'Quads',
  adductors: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves', shins: 'Calves',
};
/** Some exercises name a part of the body where the muscle should be. */
const CHART_AREAS: Record<string, Muscle> = { trunk: 'Core', hips: 'Glutes', 'upper-legs': 'Quads', wrists: 'Forearms' };

function chartMuscle(group: string): Muscle | undefined {
  const muscle = muscleTerms.find(group);
  if (muscle) return muscleTerms.up(muscle.id).map((id) => CHART[id]).find(Boolean);
  return CHART_AREAS[areaTerms.find(group)?.id ?? ''];
}

/** The muscles of an exercise, each once, in the order the library gives them. */
export const musclesOf = (groups: string[]): Muscle[] =>
  Array.from(new Set(groups.map(chartMuscle).filter((muscle): muscle is Muscle => muscle !== undefined)));

/**
 * Working sets per muscle. The first muscle of an exercise counts as a whole set and the
 * ones that help count as half, the usual way to count weekly volume.
 */
export function setsPerMuscle(sets: { muscleGroups: string[]; warmup?: boolean }[]): Record<Muscle, number> {
  const total = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;
  for (const set of sets) {
    if (set.warmup) continue;
    musclesOf(set.muscleGroups).forEach((muscle, i) => (total[muscle] += i === 0 ? 1 : 0.5));
  }
  return total;
}
