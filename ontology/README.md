# The Massimino vocabulary and ontology

One meaning for each fitness word, with all its names, and how the things of Massimino connect.

- **Vocabulary**: 14 lists of concepts (muscles, equipment, exercise families, movement patterns, set methods...), in [SKOS](https://www.w3.org/TR/skos-reference/).
- **Ontology**: the kinds of data Massimino has (exercise, programme, workout, logged set...) and their relations, in OWL. It describes kinds of data, never anybody's data.
- **Shapes**: rules in SHACL to check data against.

| Where | What |
|---|---|
| `source/*.yaml` | The only place to edit |
| `source/labels.yaml` | Names in other languages |
| `source/links.yaml` | The same concept in other open vocabularies |
| `shapes.ttl` | The rules |
| `public/ontology/` | Generated: Turtle, JSON-LD, CSV and the rules, for everybody |
| `src/lib/vocabulary/data.json`, `terms.json` | Generated: what the app reads |

People read it at [massimino.fitness/vocabulary](https://massimino.fitness/vocabulary) and [/ontology](https://massimino.fitness/ontology), programs at `/api/v1/vocabularies`, and assistants with the `look_up_term` tool of the MCP server.

## Change something

1. Edit the YAML in `source/`.
2. Run `npm run ontology:build`. It refuses a source with two concepts of one name, a loop, a missing definition or a link to nothing.
3. Run `npm test`. It checks that the published files are up to date, that every table and column named here exists, and that every choice stored in the database has a concept.
4. Raise `version` and `modified` in `source/about.yaml`.
5. For a larger change, run `python3 scripts/ontology/validate.py` too (it needs `rdflib` and `pyshacl`). It checks that the two RDF files say the same, the shapes, and the questions below.

## The rules

1. **An id is for ever.** It is part of a public address. To retire a concept, add `deprecated: true` and `replacedBy`; never delete it or give its id another meaning. A name can change, an id cannot.
2. **One word, one meaning in each list.** "Quads" and "quadriceps" are one concept with two names.
3. **A definition says what it is in one plain sentence.** No advice and no promises about health.
4. **Above and under.** A narrower concept is a kind of the broader one. The part of a muscle is also marked `mo:partOf`, because the long head of the biceps is not a kind of biceps.
5. **What changes is a value, not a concept.** "Beginner exercise" is an exercise with a level.
6. **No claim without a source.** The main muscle of an exercise family is the one that at least six in ten of its exercises name first in free-exercise-db. Where they do not agree, nothing is said.
7. **No formulas.** The estimated maximum, the weekly volume and other calculations live in the code, each in one place.
8. **A program may propose, a person decides.** An AI model can suggest names and links from a closed list. The build checks them and a person approves them.

## The questions it answers

- Which muscles are in the glutes?
- What is another word for quads?
- Which exercises share a movement with the bench press?
- Which variants does the deadlift have?
- Which equipment is a free weight?
- Which parts does the deltoid have?
- In which unit is the load stored?

## Left out on purpose

- Copyrighted training models of certification bodies.
- Injuries, diagnoses and what is safe for whom. That is for a professional.
- Joints, bones and nerves beyond what an exercise names.
- Accounts, payments and messages.

## Sources

- **[Wikidata](https://www.wikidata.org)** (CC0): names of muscles, equipment and exercises in other languages, and the links to the same concept.
- **[UBERON](https://obophenotype.github.io/uberon/)** (CC BY 3.0): links only. No text is copied.
- **[ESCO](https://esco.ec.europa.eu)** (European Commission, CC BY 4.0): links to the occupations. No text is copied.
- **[free-exercise-db](https://github.com/yuhonas/free-exercise-db)** (public domain): the main muscle of each exercise family.

The definitions are written for Massimino.

## Licence

The vocabulary, the ontology and the shapes are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), by Beresol BV. Name "Massimino" and link to https://massimino.fitness/vocabulary. The code that builds them is under the licence of the repository.
