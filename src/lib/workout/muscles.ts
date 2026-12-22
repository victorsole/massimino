/** The exercise library names muscles in many ways ("Quads", "quadriceps", "Upper Back"): one list for charts. */

export const MUSCLES = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms',
  'Core', 'Lower back', 'Glutes', 'Quads', 'Hamstrings', 'Calves',
] as const;

export type Muscle = (typeof MUSCLES)[number];

const WORDS: [RegExp, Muscle][] = [
  [/lower.?back|erector|spinal|lumbar/, 'Lower back'],
  [/chest|pec/, 'Chest'],
  [/delt|shoulder|rotator/, 'Shoulders'],
  [/bicep|brachialis/, 'Biceps'],
  [/tricep/, 'Triceps'],
  [/forearm|wrist|grip|brachioradialis/, 'Forearms'],
  [/hamstring/, 'Hamstrings'],
  [/quad|thigh|adductor|hip.?flexor|vastus/, 'Quads'],
  [/glute|abductor|\bhips?\b/, 'Glutes'],
  [/calf|calves|soleus|gastrocnemius|tibialis/, 'Calves'],
  [/\babs?\b|abdom|core|oblique|waist|serratus/, 'Core'],
  [/lat|back|trap|rhomboid|teres/, 'Back'],
];

/** The muscles of an exercise, each once, in the order the library gives them. */
export function musclesOf(groups: string[]): Muscle[] {
  const found = new Set<Muscle>();
  for (const group of groups) {
    const word = group.toLowerCase();
    const match = WORDS.find(([re]) => re.test(word));
    if (match) found.add(match[1]);
  }
  return Array.from(found);
}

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
