import type { TermList } from './words';
import { plain } from './words';

/** "Flyes" and "flye", "Leg Curls" and "leg curl": the last letter of a plural is not looked at. */
const single = (word: string): string => (word.length > 3 && !word.endsWith('ss') ? word.replace(/s$/, '') : word);
const wordsOf = (text: string): string[] => plain(text).split(' ').filter(Boolean).map(single);

/** A stretch or a massage has the name of a muscle or a position, not of the exercise it looks like. */
const NOT_TRAINING = /\b(stretch|stretches|smr|pose|foam roll\w*|massage)\b/i;
const JOINED = /\b(to|and|into|with|complex|combo)\b/i;

interface Match { id: string; from: number; to: number }

/**
 * The family whose name an exercise carries: "Barbell Incline Bench Press - Medium Grip" is an incline bench press.
 * The longest name wins, and between equals the last one, because English puts the noun at the end.
 * Two exercises joined in one ("Squat to Overhead Press") have no family: neither can replace it.
 */
export function familyOf(name: string, families: TermList): string | undefined {
  if (NOT_TRAINING.test(name)) return undefined;
  const there = wordsOf(name.replace(/\(.*?\)/g, ' '));
  const matches: Match[] = [];
  for (const term of families.terms)
    for (const known of [term.label, ...(term.alt ?? [])]) {
      const asked = wordsOf(known);
      for (let at = 0; at + asked.length <= there.length; at++)
        if (asked.every((word, i) => there[at + i] === word)) matches.push({ id: term.id, from: at, to: at + asked.length });
    }
  const [best, ...others] = matches.sort((a, b) => b.to - b.from - (a.to - a.from) || b.from - a.from);
  if (!best) return undefined;

  const related = (id: string) => families.up(id).includes(best.id) || families.up(best.id).includes(id);
  if (JOINED.test(name) && others.some((m) => (m.to <= best.from || m.from >= best.to) && !related(m.id))) return undefined;

  // "Incline Dumbbell Bench Press": every word of "incline bench press" is there, with another in between
  const closer = families.terms.find((term) =>
    term.broader?.includes(best.id) && [term.label, ...(term.alt ?? [])].some((known) => { const asked = wordsOf(known); return asked.length > 1 && asked.every((word) => there.includes(word)); }));
  return closer?.id ?? best.id;
}
