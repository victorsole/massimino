/** Muscles, body areas, equipment and movement patterns: the small part of the vocabulary that screens need. */
import data from './terms.json';
import { TermList, type Term } from './words';

export const muscleTerms = new TermList<Term>(data.muscles);
export const areaTerms = new TermList<Term>(data['body-areas']);
export const equipmentTerms = new TermList<Term>(data.equipment);
export const patternTerms = new TermList<Term>(data['movement-patterns']);

/** Exercises name a muscle or, now and then, a part of the body. */
const WORKS = [muscleTerms, areaTerms];
const NEEDS = [equipmentTerms];
const PATTERN = [patternTerms];
export const TERMS = { muscle: WORKS, equipment: NEEDS, pattern: PATTERN };
export type TermKind = keyof typeof TERMS;

const locate = (kind: TermKind, text: string) => {
  for (const list of TERMS[kind]) {
    const term = list.find(text);
    if (term) return { list, term };
  }
  return null;
};

export interface Choice {
  id: string;
  label: string;
}

/** What to offer in a filter: each thing once, whatever its spellings. A word the vocabulary does not know stays as it is. */
export function choicesFor(kind: TermKind, values: (string | null | undefined)[]): Choice[] {
  const seen = new Map<string, string>();
  for (const value of new Set(values)) {
    if (!value?.trim()) continue;
    const term = locate(kind, value)?.term;
    const id = term?.id ?? value.trim().toLowerCase();
    if (!seen.has(id)) seen.set(id, term?.label ?? value.trim());
  }
  return Array.from(seen, ([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }));
}

/** Whether one of the values is what was asked for, or a part or a kind of it: "glutes" includes the gluteus maximus. */
export function hasTerm(kind: TermKind, values: (string | null | undefined)[], asked: string): boolean {
  const wanted = locate(kind, asked);
  return values.some((value) => {
    if (!value) return false;
    const found = locate(kind, value);
    if (!wanted || !found) return value.trim().toLowerCase() === asked.trim().toLowerCase();
    return found.list === wanted.list && found.list.up(found.term.id).includes(wanted.term.id);
  });
}

/** Whether a search is the name of a muscle or of equipment that these values have, in any spelling or language. */
export const namesOneOf = (query: string, muscles: string[] | null | undefined, equipment?: string[] | null): boolean =>
  (locate('muscle', query) !== null && hasTerm('muscle', muscles ?? [], query)) ||
  (locate('equipment', query) !== null && hasTerm('equipment', equipment ?? [], query));
