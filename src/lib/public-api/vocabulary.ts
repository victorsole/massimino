// src/lib/public-api/vocabulary.ts
// The Massimino vocabulary as API resources: the lists ("vocabularies") and their concepts.
// The content comes from ontology/source through src/lib/vocabulary; nothing here reads the database.

import { isList, LIST_IDS, LISTS, VOCABULARY, VOCABULARY_FILES, vocabularyUri, type Concept, type ListId } from '@/lib/vocabulary';
import type { Page } from './http';
import { heading, list, paragraph, renderBody, timestamp } from './text';

const SOURCE = { title: 'Massimino vocabulary', uri: vocabularyUri() };
const shared = {
  lang: 'en',
  source: SOURCE,
  license: 'CC-BY-4.0',
  create_time: timestamp(VOCABULARY.issued),
  update_time: timestamp(VOCABULARY.modified),
};

function toVocabulary(id: ListId) {
  const { title, definition, terms } = LISTS[id];
  return {
    name: `vocabularies/${id}`,
    uid: id,
    title,
    ...renderBody(paragraph(definition)),
    ...shared,
    uri: vocabularyUri(id),
    version: VOCABULARY.version,
    concept_count: terms.length,
    concepts: `vocabularies/${id}/concepts`,
    download_uris: VOCABULARY_FILES,
  };
}

/** Which list the values of a relation come from. */
const RELATED = {
  body_areas: ['area', 'body-areas'],
  movement_patterns: ['pattern', 'movement-patterns'],
  mechanics: ['mechanics', 'mechanics'],
  training_types: ['training', 'training-types'],
  goals: ['goal', 'goals'],
  main_muscles: ['muscles', 'muscles'],
} as const;

const conceptName = (vocabulary: string, id: string) => `vocabularies/${vocabulary}/concepts/${id}`;

export function toConcept(vocabulary: ListId, concept: Concept) {
  const names = (ids: string[] = [], of: string = vocabulary) => ids.map((id) => conceptName(of, id));
  const alternatives = concept.alt ?? [];
  return {
    name: conceptName(vocabulary, concept.id),
    uid: concept.id,
    title: concept.label,
    ...renderBody([...paragraph(concept.definition), ...(alternatives.length ? [heading('Also called'), ...list(alternatives)] : [])]),
    ...shared,
    uri: vocabularyUri(vocabulary, concept.id),
    vocabulary: `vocabularies/${vocabulary}`,
    definition: concept.definition,
    alternative_titles: alternatives,
    translations: Object.entries(concept.labels ?? {}).map(([lang, [title, ...others]]) => ({ lang, title, alternative_titles: others })),
    broader: names(concept.broader),
    narrower: names(LISTS[vocabulary].below(concept.id)),
    related: Object.fromEntries(Object.entries(RELATED).map(([field, [key, of]]) => [field, names(concept[key], of)])),
    unit: concept.unit ?? null,
    exact_match_uris: concept.links?.exact ?? [],
    close_match_uris: concept.links?.close ?? [],
    deprecated: concept.deprecated ?? false,
    replaced_by: concept.replacedBy ? conceptName(vocabulary, concept.replacedBy) : null,
  };
}

const cut = <T,>(all: T[], page: Page) => ({ total: all.length, items: all.slice(page.offset, page.offset + page.size) });

export function listVocabularies(page: Page) {
  const { total, items } = cut(LIST_IDS, page);
  return { total, items: items.map(toVocabulary) };
}

export const getVocabulary = (id: string) => (isList(id) ? toVocabulary(id) : null);

/** With a word, only the concepts it names: "quads", "quadriceps" and "cuádriceps" are one. */
export function listConcepts(vocabulary: string, page: Page, word?: string | null) {
  if (!isList(vocabulary)) return null;
  const named = word ? LISTS[vocabulary].find(word) : undefined;
  const { total, items } = cut(word ? (named ? [named] : []) : LISTS[vocabulary].terms, page);
  return { total, items: items.map((concept) => toConcept(vocabulary, concept)) };
}

export function getConcept(vocabulary: string, id: string) {
  const concept = isList(vocabulary) ? LISTS[vocabulary].get(id) : undefined;
  return concept ? toConcept(vocabulary as ListId, concept) : null;
}
