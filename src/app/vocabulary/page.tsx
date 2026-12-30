import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { LIST_IDS, LISTS, VOCABULARY, VOCABULARY_ALTERNATES, VOCABULARY_FILES, vocabularyPath, vocabularyUri } from '@/lib/vocabulary';
import { TermSearch } from './term_search';

const COUNT = LIST_IDS.reduce((n, id) => n + LISTS[id].terms.length, 0);
const title = `Fitness Vocabulary: ${COUNT} Gym Terms Explained`;
const description = `${COUNT} fitness terms with a plain definition and their other names: muscles, equipment, exercises, movement patterns, set methods and more. Open data.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/vocabulary', types: { ...VOCABULARY_ALTERNATES, 'text/csv': VOCABULARY_FILES.csv } },
  openGraph: { title, description, url: '/vocabulary', type: 'website', images: ['/opengraph-image'] },
};

const FILES = [
  { name: 'Spreadsheet (CSV)', href: '/ontology/massimino.csv' },
  { name: 'Turtle (RDF)', href: '/ontology/massimino.ttl' },
  { name: 'JSON-LD', href: '/ontology/massimino.jsonld' },
  { name: 'Checking rules (SHACL)', href: '/ontology/shapes.ttl' },
];

export default function VocabularyPage() {
  const words = LIST_IDS.flatMap((list) => LISTS[list].terms.map((c) => ({ list, id: c.id, label: c.label, other: [...(c.alt ?? []), ...Object.values(c.labels ?? {}).flat()] })));
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'Dataset',
            '@id': vocabularyUri(),
            url: vocabularyUri(),
            name: 'Massimino fitness vocabulary',
            description,
            version: VOCABULARY.version,
            datePublished: VOCABULARY.issued,
            dateModified: VOCABULARY.modified,
            license: VOCABULARY.license,
            isAccessibleForFree: true,
            inLanguage: ['en', ...VOCABULARY.languages],
            keywords: LIST_IDS.map((id) => LISTS[id].title),
            creator: { '@id': organisationId() },
            hasPart: LIST_IDS.map((id) => ({ '@type': 'DefinedTermSet', '@id': vocabularyUri(id), name: LISTS[id].title, url: vocabularyUri(id) })),
            distribution: [
              { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: VOCABULARY_FILES.csv },
              { '@type': 'DataDownload', encodingFormat: 'text/turtle', contentUrl: VOCABULARY_FILES.turtle },
              { '@type': 'DataDownload', encodingFormat: 'application/ld+json', contentUrl: VOCABULARY_FILES.json_ld },
            ],
          },
        ]}
      />
      <h1 className="text-3xl font-bold tracking-tight">Fitness vocabulary</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {COUNT} terms, each with a plain definition, its other names and its place among the others. Massimino uses the same words everywhere.
      </p>

      <TermSearch words={words} titles={Object.fromEntries(LIST_IDS.map((id) => [id, LISTS[id].title]))} />

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LIST_IDS.map((id) => (
          <li key={id}>
            <Link href={vocabularyPath(id)} className="block h-full rounded-xl border bg-card p-4 hover:border-brand-primary">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-display text-lg font-bold">{LISTS[id].title}</span>
                <span className="text-sm text-muted-foreground">{LISTS[id].terms.length}</span>
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{LISTS[id].definition}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-12 max-w-2xl">
        <h2 className="text-xl font-bold">Use it in your own project</h2>
        <p className="mt-2 text-muted-foreground">
          The vocabulary is open under{' '}
          <a href={VOCABULARY.license} className="font-medium text-brand-primary underline underline-offset-4">CC BY 4.0</a>: use it freely and name Massimino as the source.
          The addresses of the terms do not change. It is also in the <Link href="/developers" className="font-medium text-brand-primary underline underline-offset-4">API</Link> and
          in the <Link href="/mcp" className="font-medium text-brand-primary underline underline-offset-4">MCP server</Link>, and{' '}
          <Link href="/ontology" className="font-medium text-brand-primary underline underline-offset-4">the ontology</Link> says how the terms connect to workouts and programmes.
        </p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {FILES.map((f) => (
            <li key={f.href}>
              <a href={f.href} download className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium hover:border-brand-primary">{f.name}</a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">Version {VOCABULARY.version}</p>
      </section>
    </div>
  );
}
