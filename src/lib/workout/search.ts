import type { LibraryExercise } from '@/services/workout/library';
import { musclesOf } from './muscles';

/** "body_only" and "Bodyweight" are one kind of equipment; "e-z curl bar" reads "E-z curl bar". */
export function equipmentOf(equipment: string[]): string[] {
  return Array.from(new Set(equipment.filter((e) => e && !/^(none|other|null)$/i.test(e)).map((e) => {
    const word = e.replace(/_/g, ' ').trim().toLowerCase();
    if (/^body/.test(word)) return 'Bodyweight';
    if (/^dumbbells?$/.test(word)) return 'Dumbbell';
    if (/^kettlebells?$/.test(word)) return 'Kettlebell';
    if (/^(resistance )?bands?$/.test(word)) return 'Bands';
    if (/^cables?( machine)?$/.test(word)) return 'Cable';
    return word.charAt(0).toUpperCase() + word.slice(1);
  })));
}

const words = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);

/** Every word asked for begins a word of the text, in any order; "pullup" also finds "Pull-up". */
export function textMatches(query: string, ...text: (string | null | undefined)[]): boolean {
  const asked = words(query);
  const there = words(text.filter(Boolean).join(' '));
  const joined = asked.join('');
  return asked.every((a) => there.some((t) => t.startsWith(a))) || (joined.length > 3 && words(text[0] ?? '').join('').includes(joined));
}

/** The words to look for in the database, which knows no accents or hyphens. */
export const searchWords = words;

/**
 * Exercises that match, best first. Words may come in any order and be cut short
 * ("bench inc" finds Incline Bench Press). What the person did lately comes first.
 */
export function searchLibrary(all: LibraryExercise[], { query, muscle, equipment }: { query: string; muscle: string; equipment: string }): LibraryExercise[] {
  const asked = words(query);
  return all
    .filter((e) => (!muscle || (musclesOf(e.muscles) as string[]).includes(muscle)) && (!equipment || equipmentOf(e.equipment).includes(equipment)))
    .flatMap((e) => {
      if (!textMatches(query, e.name)) return [];
      const name = words(e.name);
      const starts = asked.length > 0 && name.join(' ').startsWith(asked.join(' '));
      return [{ e, starts, length: name.length, main: muscle !== '' && musclesOf(e.muscles)[0] === muscle }];
    })
    .sort((a, b) =>
      (b.e.lastDone ?? '').localeCompare(a.e.lastDone ?? '')
      || Number(b.main) - Number(a.main)
      || Number(b.starts) - Number(a.starts)
      || (asked.length > 0 ? a.length - b.length : 0)
      || a.e.name.localeCompare(b.e.name))
    .map((m) => m.e);
}
