import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { isList, LIST_IDS, LISTS, VOCABULARY, vocabularyPath, vocabularyUri, type Concept, type ConceptList } from '@/lib/vocabulary';

type Props = { params: Promise<{ list: string }> };

export const generateStaticParams = () => LIST_IDS.map((list) => ({ list }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { list: id } = await params;
  if (!isList(id)) return { title: 'Page not found', robots: { index: false } };
  const list = LISTS[id];
  const title = `${list.title}: Fitness Vocabulary`;
  const description = `${list.terms.length} terms with a plain definition. ${list.definition}`;
  const url = vocabularyPath(id);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website', images: ['/opengraph-image'] } };
}

/** A concept with two parents is shown under the first one only. */
function Branch({ list, concepts }: { list: ConceptList; concepts: Concept[] }) {
  return (
    <ul>
      {concepts.map((c) => {
        const under = list.below(c.id).map((id) => list.get(id)!).filter((child) => child.broader?.[0] === c.id);
        return (
          <li key={c.id}>
            <Link href={vocabularyPath(list.id, c.id)} prefetch={false} className="group flex min-h-11 flex-col justify-center gap-x-4 border-b py-2 sm:flex-row sm:items-baseline sm:justify-start">
              <span className="shrink-0 font-medium group-hover:text-brand-primary sm:w-60">{c.label}</span>
              <span className="text-sm text-muted-foreground">{c.definition}</span>
            </Link>
            {under.length > 0 && <div className="ml-3 border-l pl-3 sm:ml-4 sm:pl-4"><Branch list={list} concepts={under} /></div>}
          </li>
        );
      })}
    </ul>
  );
}

export default async function VocabularyListPage({ params }: Props) {
  const { list: id } = await params;
  if (!isList(id)) notFound();
  const list = LISTS[id];
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'DefinedTermSet',
            '@id': vocabularyUri(id),
            url: vocabularyUri(id),
            name: list.title,
            description: list.definition,
            inLanguage: 'en',
            license: VOCABULARY.license,
            publisher: { '@id': organisationId() },
            hasDefinedTerm: list.terms.map((c) => ({ '@type': 'DefinedTerm', '@id': vocabularyUri(id, c.id), name: c.label, description: c.definition })),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Fitness vocabulary', item: vocabularyUri() },
              { '@type': 'ListItem', position: 2, name: list.title, item: vocabularyUri(id) },
            ],
          },
        ]}
      />
      <Link href="/vocabulary" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Fitness vocabulary
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{list.title}</h1>
      <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">{list.definition}</p>
      <Branch list={list} concepts={list.terms.filter((c) => !c.broader?.length)} />
    </div>
  );
}
