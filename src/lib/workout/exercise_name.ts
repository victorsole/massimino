/** "Standing balance on one foot (3x15 sec)" and "standing balance on one foot" are the same. */
export const plainName = (name: string): string =>
  name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '');

const EQUIPMENT = /barbell|dumbbell|machine|cable|kettlebell|band|smith|weight|assisted|plate|trx|suspension|ball|bar\b/i;

/**
 * The library's exercise for a name from another app. They write "Bench Press (Barbell)"
 * where the library says "Barbell Bench Press". When the equipment does not match there is no
 * answer: a dumbbell press must never be saved as a barbell press.
 */
export function matchExercise<T extends { name: string; equipment?: string[] }>(name: string, byPlainName: Map<string, T>): T | null {
  const inBrackets = name.match(/\(([^)]*)\)/)?.[1] ?? '';
  if (!EQUIPMENT.test(inBrackets)) return byPlainName.get(plainName(name)) ?? null;
  const base = name.replace(/\(.*?\)/g, ' ');
  const named = byPlainName.get(plainName(`${inBrackets} ${base}`)) ?? byPlainName.get(plainName(`${base} ${inBrackets}`));
  if (named) return named;
  // "Bench Press", which our library does with a barbell and nothing else
  const plain = byPlainName.get(plainName(base));
  return plain?.equipment?.length === 1 && plainName(plain.equipment[0]!) === plainName(inBrackets) ? plain : null;
}
