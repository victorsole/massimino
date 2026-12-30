/**
 * The Massimino vocabulary for the server: every list, the addresses of the concepts and what is known about an exercise.
 * The source is ontology/source; run "npm run ontology:build" after a change. Screens use ./terms, which is smaller.
 */
import data from './data.json';
import { familyOf } from './family';
import { plain, TermList, type Term } from './words';

export interface Concept extends Term {
  definition: string;
  /** A group of muscles, not one muscle. */
  kind?: string;
  unit?: string;
  deprecated?: boolean;
  replacedBy?: string;
  links?: { exact?: string[]; close?: string[]; broad?: string[] };
  area?: string[];
  pattern?: string[];
  mechanics?: string[];
  training?: string[];
  goal?: string[];
  muscles?: string[];
}
export interface ConceptList extends TermList<Concept> {
  id: ListId;
  title: string;
  definition: string;
  /** The class of its concepts in the ontology: Muscle, Equipment. */
  class: string;
}
export type ListId = keyof typeof data.lists;

export const VOCABULARY = { version: data.version, issued: data.issued, modified: data.modified, license: data.license, languages: data.languages };
export const MODEL = data.model;
const VOCABULARY_PATH = '/vocabulary';
export const vocabularyPath = (list?: string, id?: string): string => [VOCABULARY_PATH, list, id].filter(Boolean).join('/');
/** The permanent address of a concept: it is its identity, so it never depends on where the site runs. */
export const vocabularyUri = (list?: string, id?: string): string => `${data.site}${vocabularyPath(list, id)}`;

/** The whole vocabulary in one file, for each kind of reader. */
export const VOCABULARY_FILES = {
  turtle: `${data.site}/ontology/massimino.ttl`,
  json_ld: `${data.site}/ontology/massimino.jsonld`,
  csv: `${data.site}/ontology/massimino.csv`,
  shapes: `${data.site}/ontology/shapes.ttl`,
};
/** For the head of a page: where a program finds the same thing as data. */
export const VOCABULARY_ALTERNATES = { 'text/turtle': VOCABULARY_FILES.turtle, 'application/ld+json': VOCABULARY_FILES.json_ld };
export const ONTOLOGY_URI = `${data.site}/ontology`;

export const LISTS = Object.fromEntries(
  Object.entries(data.lists).map(([id, { concepts, ...list }]) => [id, Object.assign(new TermList(concepts as Concept[]), { id, ...list })]),
) as Record<ListId, ConceptList>;
export const LIST_IDS = Object.keys(LISTS) as ListId[];
export const isList = (id: string): id is ListId => Object.hasOwn(LISTS, id);

/** The concept a word names in any list, for a question such as "what is an RDL?". The main names go first. */
export function findConcepts(text: string): { list: ListId; concept: Concept }[] {
  return LIST_IDS.flatMap((list) => {
    const concept = LISTS[list].find(text);
    return concept ? [{ list, concept }] : [];
  });
}

/**
 * The concepts named inside a sentence, longest names first: "is an RDL good for my isquios?" names two.
 * Only lists whose words mean one thing in everyday talk are read.
 */
const SPOKEN: ListId[] = ['exercise-families', 'muscles', 'equipment', 'set-methods', 'programming'];
export function conceptsIn(text: string, most = 6): { list: ListId; concept: Concept }[] {
  const words = plain(text).split(' ').filter(Boolean);
  const taken = words.map(() => false);
  const found: { list: ListId; concept: Concept }[] = [];
  for (let size = Math.min(5, words.length); size > 0; size--)
    for (let at = 0; at + size <= words.length; at++) {
      if (taken.slice(at, at + size).some(Boolean)) continue;
      const name = words.slice(at, at + size).join(' ');
      if (name.length < 3) continue;
      for (const list of SPOKEN) {
        const concept = LISTS[list].find(name);
        if (!concept) continue;
        taken.fill(true, at, at + size);
        if (!found.some((f) => f.concept === concept)) found.push({ list, concept });
        break;
      }
    }
  return found.slice(0, most);
}

export interface ExerciseConcepts {
  /** The first one is the main one. */
  muscles: string[];
  body_areas: string[];
  equipment: string[];
  family: string | null;
  movement_pattern: string | null;
}

/** What the vocabulary knows about an exercise as it is stored. Every value is the id of a concept. */
export function exerciseConcepts(row: { name: string; muscleGroups: string[]; equipment: string[]; movementPattern?: string | null; type?: string | null }): ExerciseConcepts {
  const ids = (list: ListId, texts: string[]) => LISTS[list].findAll(texts).map((c) => c.id);
  const family = row.type === 'Mobility' ? undefined : familyOf(row.name, LISTS['exercise-families']);
  // The family says it more exactly (horizontal push) than the stored word (push)
  const pattern = (family && LISTS['exercise-families'].get(family)?.pattern?.[0]) || LISTS['movement-patterns'].find(row.movementPattern)?.id;
  return {
    muscles: ids('muscles', row.muscleGroups),
    body_areas: ids('body-areas', row.muscleGroups.filter((m) => !LISTS.muscles.find(m))),
    equipment: ids('equipment', row.equipment),
    family: family ?? null,
    movement_pattern: pattern ?? null,
  };
}
