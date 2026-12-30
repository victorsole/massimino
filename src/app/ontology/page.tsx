import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { LIST_IDS, LISTS, MODEL, ONTOLOGY_URI, VOCABULARY, VOCABULARY_ALTERNATES, VOCABULARY_FILES, vocabularyPath, vocabularyUri } from '@/lib/vocabulary';

const title = 'Fitness Ontology: Open Data Model for Training';
const description = 'An open fitness ontology in RDF: how exercises, muscles, equipment, programmes, workouts and logged sets connect. Free to use under CC BY 4.0.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/ontology', types: VOCABULARY_ALTERNATES },
  openGraph: { title, description, url: '/ontology', type: 'website', images: ['/opengraph-image'] },
};

const LABEL = new Map(MODEL.classes.map((c) => [c.id, c.label]));
const className = (id: string) => LABEL.get(id) ?? id.replace(/(?<=[a-z])(?=[A-Z])/g, ' ');

/** Every name here is an address: massimino.fitness/ontology#Exercise opens this page at the exercise. */
export default function OntologyPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'Dataset',
            '@id': ONTOLOGY_URI,
            url: ONTOLOGY_URI,
            name: 'Massimino fitness ontology',
            description,
            version: VOCABULARY.version,
            datePublished: VOCABULARY.issued,
            dateModified: VOCABULARY.modified,
            license: VOCABULARY.license,
            isAccessibleForFree: true,
            inLanguage: 'en',
            creator: { '@id': organisationId() },
            keywords: MODEL.classes.map((c) => c.label),
            distribution: [
              { '@type': 'DataDownload', encodingFormat: 'text/turtle', contentUrl: VOCABULARY_FILES.turtle },
              { '@type': 'DataDownload', encodingFormat: 'application/ld+json', contentUrl: VOCABULARY_FILES.json_ld },
            ],
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Fitness vocabulary', item: vocabularyUri() },
              { '@type': 'ListItem', position: 2, name: 'Fitness ontology', item: ONTOLOGY_URI },
            ],
          },
        ]}
      />
      <Link href="/vocabulary" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Fitness vocabulary
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Fitness ontology</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        The vocabulary says what each word means. The ontology says how things connect: a programme has workouts, a workout has exercises, and an exercise works muscles and needs equipment.
      </p>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        It describes the kinds of data, never anybody&apos;s data. It is open under <a href={VOCABULARY.license} className="font-medium text-brand-primary underline underline-offset-4">CC BY 4.0</a>. Files: <a href="/ontology/massimino.ttl" className="font-medium text-brand-primary underline underline-offset-4">Turtle</a>,{' '}
        <a href="/ontology/massimino.jsonld" className="font-medium text-brand-primary underline underline-offset-4">JSON-LD</a>.
      </p>

      <h2 className="mt-10 text-xl font-bold">Things</h2>
      <dl className="mt-3">
        {MODEL.classes.map((c) => (
          <div key={c.id} id={c.id} className="scroll-mt-24 gap-x-4 border-b py-3 sm:flex">
            <dt className="shrink-0 font-medium sm:w-60">{c.label}</dt>
            <dd className="text-sm text-muted-foreground">{c.definition}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-xl font-bold">Terms</h2>
      <p className="mt-2 text-muted-foreground">Each kind of term is a list of the vocabulary.</p>
      <dl className="mt-3">
        {LIST_IDS.map((id) => (
          <div key={id} id={LISTS[id].class} className="scroll-mt-24 gap-x-4 border-b py-3 sm:flex">
            <dt className="shrink-0 sm:w-60">
              <Link href={vocabularyPath(id)} className="font-medium text-brand-primary underline underline-offset-4">{LISTS[id].title}</Link>
            </dt>
            <dd className="text-sm text-muted-foreground">{LISTS[id].definition}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-xl font-bold">Relations</h2>
      <dl className="mt-3">
        {MODEL.relations.map((r) => (
          <div key={r.id} id={r.id} className="scroll-mt-24 gap-x-4 border-b py-3 sm:flex">
            <dt className="shrink-0 font-medium sm:w-60">{r.label}</dt>
            <dd className="text-sm text-muted-foreground">
              {r.definition}
              <span className="mt-1 block text-foreground">{r.from.map(className).join(', ')} to {className(r.to)}</span>
            </dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-xl font-bold">Values</h2>
      <dl className="mt-3">
        {MODEL.values.map((v) => (
          <div key={v.id} id={v.id} className="scroll-mt-24 gap-x-4 border-b py-3 sm:flex">
            <dt className="shrink-0 font-medium sm:w-60">{v.label}</dt>
            <dd className="text-sm text-muted-foreground">
              {v.definition}
              <span className="mt-1 block text-foreground">{v.from.map(className).join(', ')}, {v.type}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
