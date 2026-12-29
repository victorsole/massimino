/** The public page of an exercise and of a muscle: addresses, names and which ones search engines should list. */

export const exercisePath = (slug: string): string => `/exercises/${slug}`;
export const musclePath = (muscle: string): string => `/exercises/muscles/${muscle.toLowerCase().replace(/\s+/g, '-')}`;

/** Every muscle the library uses, in the order of the body from top to bottom. */
export const MUSCLES = [
  'neck', 'traps', 'shoulders', 'chest', 'biceps', 'triceps', 'forearms', 'lats', 'middle back', 'lower back',
  'abdominals', 'glutes', 'quadriceps', 'hamstrings', 'adductors', 'abductors', 'calves',
];

export const muscleOf = (segment: string): string | undefined => MUSCLES.find((muscle) => musclePath(muscle).endsWith(`/${segment}`));

const BEFORE_NOUN: Record<string, string> = {
  traps: 'trap', shoulders: 'shoulder', forearms: 'forearm', lats: 'lat', abdominals: 'abdominal', glutes: 'glute',
  hamstrings: 'hamstring', adductors: 'adductor', abductors: 'abductor', calves: 'calf',
};
/** "shoulder exercises", not "shoulders exercises" */
export const muscleExercises = (muscle: string): string => `${BEFORE_NOUN[muscle] ?? muscle} exercises`;

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The import lost the dash in names like "Bench Press - Powerlifting" and left the spaces around it. */
export const exerciseName = (name: string): string => name.trim().replace(/\s{2,}/g, ' - ');

/** The instructions, one step for each line. */
export const exerciseSteps = (instructions?: string | null): string[] =>
  (instructions ?? '').split('\n').map((line) => line.trim()).filter(Boolean);

/** A real guide, worth a place in a search engine: a line or two is not. */
export function isFullGuide(instructions?: string | null): boolean {
  const steps = exerciseSteps(instructions);
  return steps.length >= 3 && steps.join(' ').split(/\s+/).length >= 80;
}

const EQUIPMENT: Record<string, string> = { 'body only': 'no equipment', other: 'other equipment', 'e-z curl bar': 'EZ curl bar' };
export const equipmentName = (equipment: string): string => EQUIPMENT[equipment.toLowerCase()] ?? equipment.toLowerCase();

/** "chest, shoulders and triceps" */
export function inWords(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
