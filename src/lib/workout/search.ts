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

/**
 * Exercises that match, best first. Words may come in any order and be cut short
 * ("bench inc" finds Incline Bench Press). What the person did lately comes first.
 */
export function searchLibrary(all: LibraryExercise[], { query, muscle, equipment }: { query: string; muscle: string; equipment: string }): LibraryExercise[] {
  const asked = words(query);
  const joined = asked.join('');
  return all
    .filter((e) => (!muscle || (musclesOf(e.muscles) as string[]).includes(muscle)) && (!equipment || equipmentOf(e.equipment).includes(equipment)))
    .flatMap((e) => {
      const name = words(e.name);
      // "pullup" finds "Pull-up"
      const together = joined.length > 3 && name.join('').includes(joined);
      if (!together && !asked.every((a) => name.some((n) => n.startsWith(a)))) return [];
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
