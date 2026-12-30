#!/usr/bin/env node
/**
 * Builds the Massimino vocabulary and ontology from ontology/source/*.yaml.
 *   node scripts/ontology/build.mjs           writes the files
 *   node scripts/ontology/build.mjs --check   fails when the files are not up to date
 *
 * Written files (never edit them by hand):
 *   public/ontology/massimino.ttl, massimino.jsonld, massimino.csv, shapes.ttl
 *   src/lib/vocabulary/data.json    everything the server reads
 *   src/lib/vocabulary/terms.json   muscles, body areas, equipment and patterns, small enough for the browser
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = path.join(ROOT, 'ontology/source');
const read = (name) => parse(fs.readFileSync(path.join(SOURCE, name), 'utf8')) ?? {};

export const plain = (text) =>
  String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();

const META = read('about.yaml');
const VOCAB = `${META.site}/vocabulary`;
const ONTOLOGY = `${META.site}/ontology`;
const LANGUAGES = META.languages;
const model = read('model.yaml');
const labels = read('labels.yaml');
const links = read('links.yaml');

const schemes = Object.fromEntries(META.lists.map((id) => [id, read(`${id}.yaml`)]));
const classOf = Object.fromEntries(Object.entries(model.concept_classes).map(([name, scheme]) => [scheme, name]));

// ── Checks ───────────────────────────────────────────────────────────────────────────
const problems = [];
const problem = (where, what) => problems.push(`${where}: ${what}`);
/** The relations a concept may carry in the source, and the list each one points at. */
const RELATIONS = {
  area: ['body-areas', 'inBodyArea'], pattern: ['movement-patterns', 'hasMovementPattern'], mechanics: ['mechanics', 'hasMechanics'],
  training: ['training-types', 'hasTrainingType'], goal: ['goals', 'hasGoal'], muscles: ['muscles', 'mainMuscle'],
};
const KNOWN = new Set(['label', 'alt', 'hidden', 'def', 'broader', 'kind', 'unit', 'since', 'deprecated', 'replacedBy', ...Object.keys(RELATIONS)]);
const LINK_KINDS = ['exact', 'close', 'broad'];

for (const [scheme, { title, definition, concepts }] of Object.entries(schemes)) {
  if (!title || !definition) problem(scheme, 'needs a title and a definition');
  if (!classOf[scheme]) problem(scheme, 'has no class in model.yaml');
  const names = new Map();
  for (const [id, c] of Object.entries(concepts)) {
    const at = `${scheme}/${id}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) problem(at, 'the id must be lower case words joined by hyphens');
    if (!c.label || !c.def) problem(at, 'needs a label and a definition');
    if (c.def && !/[.]$/.test(c.def)) problem(at, 'the definition must end with a full stop');
    for (const key of Object.keys(c)) if (!KNOWN.has(key)) problem(at, `unknown field "${key}"`);
    for (const parent of c.broader ?? []) if (!concepts[parent]) problem(at, `broader "${parent}" does not exist`);
    for (const [field, [target]] of Object.entries(RELATIONS))
      for (const value of c[field] ?? []) if (!schemes[target].concepts[value]) problem(at, `${field} "${value}" is not in ${target}`);
    if (c.deprecated && !c.replacedBy) problem(at, 'a deprecated concept must say what replaces it');
    if (c.replacedBy && !concepts[c.replacedBy]) problem(at, `replacedBy "${c.replacedBy}" does not exist`);
    // One word, one meaning in each list
    const translated = Object.values(labels[scheme]?.[id] ?? {}).flat();
    for (const name of [c.label, id, ...(c.alt ?? []), ...(c.hidden ?? []), ...translated]) {
      const key = plain(name);
      if (names.has(key) && names.get(key) !== id) problem(at, `"${name}" already means ${names.get(key)}`);
      names.set(key, id);
    }
    const seen = new Set([id]);
    const climb = (x) => (concepts[x]?.broader ?? []).forEach((p) => {
      if (p === id) problem(at, 'is above itself');
      else if (!seen.has(p)) { seen.add(p); climb(p); }
    });
    climb(id);
  }
}
for (const [file, content] of [['labels.yaml', labels], ['links.yaml', links]])
  for (const [scheme, entries] of Object.entries(content))
    for (const [id, entry] of Object.entries(entries)) {
      if (!schemes[scheme]?.concepts[id]) problem(file, `${scheme}/${id} does not exist`);
      for (const key of Object.keys(entry))
        if (!(file === 'labels.yaml' ? LANGUAGES : LINK_KINDS).includes(key)) problem(file, `${scheme}/${id} has an unknown key "${key}"`);
    }
const classes = { ...model.classes, ...Object.fromEntries(Object.keys(model.concept_classes).map((c) => [c, {}])) };
for (const [kind, group] of [['relations', model.relations], ['values', model.values]])
  for (const [id, r] of Object.entries(group)) {
    for (const name of [...r.from, ...(kind === 'relations' ? [r.to] : [])]) if (!classes[name]) problem(`model.yaml ${id}`, `class "${name}" does not exist`);
    if (r.sub && !r.sub.includes(':') && !model.relations[r.sub]) problem(`model.yaml ${id}`, `sub "${r.sub}" does not exist`);
  }
if (problems.length) {
  console.error(`${problems.length} problem(s) in the source:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

// ── The graph: one list of statements for every format ───────────────────────────────
const iri = (value) => ({ iri: value });
const say = (value, lang) => ({ value, lang });
const typed = (value, type) => ({ value: String(value), type });
const PREFIXES = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#', owl: 'http://www.w3.org/2002/07/owl#',
  xsd: 'http://www.w3.org/2001/XMLSchema#', skos: 'http://www.w3.org/2004/02/skos/core#', dct: 'http://purl.org/dc/terms/',
  schema: 'https://schema.org/', mo: `${ONTOLOGY}#`,
};
const full = (name) => { const [p, rest] = name.split(/:(.*)/s); return PREFIXES[p] ? PREFIXES[p] + rest : name; };
const nodes = [];
const node = (id, types, properties) => nodes.push({ id, types, properties: properties.filter(([, values]) => values.length > 0) });
const conceptIri = (scheme, id) => `${VOCAB}/${scheme}/${id}`;

node(ONTOLOGY, ['owl:Ontology'], [
  ['dct:title', [say(META.title, 'en')]], ['dct:description', [say(META.description, 'en')]], ['dct:creator', [say(META.creator)]],
  ['dct:license', [iri(META.license)]], ['dct:issued', [typed(META.issued, 'xsd:date')]], ['dct:modified', [typed(META.modified, 'xsd:date')]],
  ['owl:versionInfo', [say(META.version)]], ['owl:versionIRI', [iri(`${ONTOLOGY}/${META.version}`)]], ['rdfs:seeAlso', [iri(VOCAB)]],
]);
const term = (id) => full(id.includes(':') ? id : `mo:${id}`);
for (const [id, c] of Object.entries(model.classes))
  node(term(id), ['owl:Class'], [
    ['rdfs:label', [say(c.label, 'en')]], ['rdfs:comment', [say(c.def, 'en')]], ['rdfs:subClassOf', c.sub ? [iri(term(c.sub))] : []],
    ['rdfs:seeAlso', (c.close ?? []).map(iri)], ['rdfs:isDefinedBy', [iri(ONTOLOGY)]],
  ]);
for (const [id, scheme] of Object.entries(model.concept_classes))
  node(term(id), ['owl:Class'], [
    ['rdfs:label', [say(id.replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`), 'en')]],
    ['rdfs:comment', [say(schemes[scheme].definition, 'en')]], ['rdfs:subClassOf', [iri(full('skos:Concept'))]], ['rdfs:isDefinedBy', [iri(ONTOLOGY)]],
  ]);
const domains = (from) => (from.length === 1 ? iri(term(from[0])) : { union: from.map(term) });
for (const [id, r] of Object.entries(model.relations))
  node(term(id), ['owl:ObjectProperty'], [
    ['rdfs:label', [say(r.label, 'en')]], ['rdfs:comment', [say(r.def, 'en')]], ['rdfs:domain', [domains(r.from)]], ['rdfs:range', [iri(term(r.to))]],
    ['rdfs:subPropertyOf', r.sub ? [iri(term(r.sub))] : []], ['rdfs:isDefinedBy', [iri(ONTOLOGY)]],
  ]);
for (const [id, r] of Object.entries(model.values))
  node(term(id), ['owl:DatatypeProperty'], [
    ['rdfs:label', [say(r.label, 'en')]], ['rdfs:comment', [say(r.def, 'en')]], ['rdfs:domain', [domains(r.from)]], ['rdfs:range', [iri(full(`xsd:${r.type}`))]],
    ['rdfs:isDefinedBy', [iri(ONTOLOGY)]],
  ]);
for (const [scheme, { title, definition, concepts }] of Object.entries(schemes)) {
  const narrower = (id) => Object.keys(concepts).filter((x) => concepts[x].broader?.includes(id));
  const tops = Object.keys(concepts).filter((id) => !concepts[id].broader?.length);
  node(`${VOCAB}/${scheme}`, ['skos:ConceptScheme'], [
    ['dct:title', [say(title, 'en')]], ['skos:prefLabel', [say(title, 'en')]], ['skos:definition', [say(definition, 'en')]], ['dct:license', [iri(META.license)]],
    ['owl:versionInfo', [say(META.version)]], ['skos:hasTopConcept', tops.map((id) => iri(conceptIri(scheme, id)))],
  ]);
  Object.entries(concepts).forEach(([id, c], position) => {
    const here = conceptIri(scheme, id);
    const tr = labels[scheme]?.[id] ?? {};
    const isPart = scheme === 'muscles' && (c.broader ?? []).some((p) => concepts[p].kind !== 'group');
    const to = (list) => (list ?? []).map((x) => iri(conceptIri(scheme, x)));
    const link = links[scheme]?.[id] ?? {};
    node(here, ['skos:Concept', `mo:${classOf[scheme]}`], [
      ['skos:inScheme', [iri(`${VOCAB}/${scheme}`)]], ['skos:topConceptOf', c.broader?.length ? [] : [iri(`${VOCAB}/${scheme}`)]],
      ['skos:prefLabel', [say(c.label, 'en'), ...LANGUAGES.filter((l) => tr[l]).map((l) => say([tr[l]].flat()[0], l))]],
      ['skos:altLabel', [...(c.alt ?? []).map((a) => say(a, 'en')), ...LANGUAGES.flatMap((l) => [tr[l] ?? []].flat().slice(1).map((a) => say(a, l)))]],
      ['skos:hiddenLabel', (c.hidden ?? []).map((a) => say(a, 'en'))],
      ['skos:definition', [say(c.def, 'en')]], ['skos:broader', to(c.broader)], ['skos:narrower', to(narrower(id))],
      ['mo:partOf', isPart ? to(c.broader) : []],
      ['skos:notation', schemes[scheme].ordered ? [typed(position + 1, 'xsd:integer')] : []],
      ['schema:unitCode', c.unit ? [say(c.unit)] : []],
      ...Object.entries(RELATIONS).map(([field, [target, relation]]) => [`mo:${relation}`, (c[field] ?? []).map((x) => iri(conceptIri(target, x)))]),
      ['skos:exactMatch', (link.exact ?? []).map(iri)], ['skos:closeMatch', (link.close ?? []).map(iri)], ['skos:broadMatch', (link.broad ?? []).map(iri)],
      ['owl:deprecated', c.deprecated ? [typed(true, 'xsd:boolean')] : []], ['dct:isReplacedBy', c.replacedBy ? to([c.replacedBy]) : []],
    ]);
  });
}

// ── Turtle ───────────────────────────────────────────────────────────────────────────
const quote = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
const short = (value) => {
  for (const [p, base] of Object.entries(PREFIXES))
    if (value.startsWith(base) && /^[A-Za-z][\w-]*$/.test(value.slice(base.length))) return `${p}:${value.slice(base.length)}`;
  return `<${value}>`;
};
const turtle = (v) =>
  v.union ? `[ a owl:Class ; owl:unionOf ( ${v.union.map(short).join(' ')} ) ]`
    : v.iri ? short(v.iri) : `${quote(v.value)}${v.lang ? `@${v.lang}` : v.type ? `^^${v.type}` : ''}`;
const ttl = [
  `# ${META.title}, version ${META.version}. Licence: ${META.license}`,
  '# Made by scripts/ontology/build.mjs from ontology/source. Do not edit this file.',
  ...Object.entries(PREFIXES).map(([p, base]) => `@prefix ${p}: <${base}> .`),
  ...nodes.map((n) => `\n${short(n.id)} a ${n.types.join(', ')} ;\n${n.properties.map(([p, values]) => `    ${p} ${values.map(turtle).join(', ')}`).join(' ;\n')} .`),
  '',
].join('\n');

// ── JSON-LD ──────────────────────────────────────────────────────────────────────────
const json = (v) =>
  v.union ? { '@type': 'owl:Class', 'owl:unionOf': { '@list': v.union.map((u) => ({ '@id': u })) } }
    : v.iri ? { '@id': v.iri } : v.lang ? { '@value': v.value, '@language': v.lang } : v.type ? { '@value': v.value, '@type': v.type } : v.value;
const jsonld = `${JSON.stringify({
  '@context': PREFIXES,
  '@graph': nodes.map((n) => ({ '@id': n.id, '@type': n.types, ...Object.fromEntries(n.properties.map(([p, values]) => [p, values.length === 1 ? json(values[0]) : values.map(json)])) })),
}, null, 1)}\n`;

// ── CSV ──────────────────────────────────────────────────────────────────────────────
const cell = (text) => (/[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
const csv = `${[
  ['uri', 'list', 'id', 'label_en', 'other_names_en', 'definition_en', 'broader', ...LANGUAGES.map((l) => `label_${l}`), 'exact_match', 'close_match'],
  ...Object.entries(schemes).flatMap(([scheme, { concepts }]) => Object.entries(concepts).map(([id, c]) => {
    const tr = labels[scheme]?.[id] ?? {}; const link = links[scheme]?.[id] ?? {};
    return [conceptIri(scheme, id), scheme, id, c.label, (c.alt ?? []).join(' | '), c.def, (c.broader ?? []).join(' | '),
      ...LANGUAGES.map((l) => [tr[l] ?? []].flat()[0] ?? ''), (link.exact ?? []).join(' | '), (link.close ?? []).join(' | ')];
  })),
].map((row) => row.map(cell).join(',')).join('\n')}\n`;

// ── What the app reads ───────────────────────────────────────────────────────────────
const data = `${JSON.stringify({
  version: META.version, issued: META.issued, modified: META.modified, license: META.license, site: META.site, languages: LANGUAGES,
  lists: Object.fromEntries(Object.entries(schemes).map(([scheme, { title, definition, concepts }]) => [scheme, {
    title, definition, class: classOf[scheme],
    concepts: Object.entries(concepts).map(([id, c]) => ({
      id, label: c.label, definition: c.def, ...(c.alt && { alt: c.alt }), ...(c.hidden && { hidden: c.hidden }), ...(c.broader && { broader: c.broader }),
      ...(c.kind && { kind: c.kind }), ...(c.unit && { unit: c.unit }), ...(c.deprecated && { deprecated: true, replacedBy: c.replacedBy }),
      ...(labels[scheme]?.[id] && { labels: Object.fromEntries(Object.entries(labels[scheme][id]).map(([l, v]) => [l, [v].flat()])) }),
      ...(links[scheme]?.[id] && { links: links[scheme][id] }),
      ...Object.fromEntries(Object.keys(RELATIONS).filter((f) => c[f]).map((f) => [f, c[f]])),
    })),
  }])),
  model: {
    classes: Object.entries(model.classes).map(([id, c]) => ({ id, label: c.label, definition: c.def })),
    relations: Object.entries(model.relations).map(([id, r]) => ({ id, label: r.label, definition: r.def, from: r.from, to: r.to })),
    values: Object.entries(model.values).map(([id, r]) => ({ id, label: r.label, definition: r.def, from: r.from, type: r.type })),
  },
})}\n`;

const terms = `${JSON.stringify(Object.fromEntries(['muscles', 'body-areas', 'equipment', 'movement-patterns'].map((scheme) => [scheme,
  Object.entries(schemes[scheme].concepts).map(([id, c]) => ({
    id, label: c.label, ...(c.broader && { broader: c.broader }),
    alt: [...(c.alt ?? []), ...(c.hidden ?? []), ...Object.values(labels[scheme]?.[id] ?? {}).flat()],
  }))])))}\n`;

const files = {
  'public/ontology/massimino.ttl': ttl, 'public/ontology/massimino.jsonld': jsonld, 'public/ontology/massimino.csv': csv,
  'public/ontology/shapes.ttl': fs.readFileSync(path.join(ROOT, 'ontology/shapes.ttl'), 'utf8'), 'src/lib/vocabulary/data.json': data,
  'src/lib/vocabulary/terms.json': terms,
};
if (process.argv.includes('--check')) {
  const old = Object.entries(files).filter(([f, text]) => !fs.existsSync(path.join(ROOT, f)) || fs.readFileSync(path.join(ROOT, f), 'utf8') !== text).map(([f]) => f);
  if (old.length) { console.error(`Not up to date: ${old.join(', ')}. Run npm run ontology:build.`); process.exit(1); }
  console.log('The vocabulary files are up to date.');
} else {
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), text); }
  const n = Object.values(schemes).reduce((sum, s) => sum + Object.keys(s.concepts).length, 0);
  console.log(`Version ${META.version}: ${Object.keys(schemes).length} lists, ${n} concepts, ${Object.keys(model.classes).length} classes, ${Object.keys(model.relations).length} relations, ${Object.keys(model.values).length} values.`);
}
