import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { JsonLd } from '@/components/seo/json_ld';
import { capital, exercisePath, muscleExercises, musclePath, MUSCLES } from '@/lib/exercise_page';
import { isList, LISTS, vocabularyPath, vocabularyUri, type Concept, type ListId } from '@/lib/vocabulary';
import { familyOf } from '@/lib/vocabulary/family';
import { publicExercises } from '@/services/workout/public_exercises';

type Props = { params: Promise<{ list: string; concept: string }> };

export const revalidate = 86400;
export const generateStaticParams = () => [];

const LANGUAGE = new Intl.DisplayNames('en', { type: 'language' });
const SITES: Record<string, string> = { 'www.wikidata.org': 'Wikidata', 'purl.obolibrary.org': 'UBERON', 'data.europa.eu': 'ESCO' };
const siteName = (uri: string) => SITES[new URL(uri).hostname] ?? new URL(uri).hostname;

const read = async (params: Props['params']) => {
  const { list, concept } = await params;
  const found = isList(list) ? LISTS[list].get(concept) : undefined;
  return found ? { list: list as ListId, concept: found } : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await read(params);
  if (!found) return { title: 'Page not found', robots: { index: false } };
  const { list, concept } = found;
  const title = `${concept.label}: Definition and Other Names`;
  const description = `${concept.definition}${concept.alt?.length ? ` Also called ${concept.alt.slice(0, 3).join(', ')}.` : ''}`;
  const url = vocabularyPath(list, concept.id);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website', images: ['/opengraph-image'] } };
}

function Links({ title, list, ids }: { title: string; list: ListId; ids: string[] | undefined }) {
  if (!ids?.length) return null;
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{title}</dt>
      <dd className="mt-2 flex flex-wrap gap-2">
        {ids.map((id) => (
          <Link key={id} href={vocabularyPath(list, id)} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium hover:border-brand-primary">
            {LISTS[list].get(id)!.label}
          </Link>
        ))}
      </dd>
    </div>
  );
}

/** The exercises that carry the name of this family or of one under it. */
async function exercisesOf(concept: Concept) {
  const family = LISTS['exercise-families'];
  const wanted = new Set(family.down(concept.id));
  return (await publicExercises()).filter((e) => wanted.has(familyOf(e.name, family) ?? ''));
}

export default async function ConceptPage({ params }: Props) {
  const found = await read(params);
  if (!found) notFound();
  const { list: id, concept } = found;
  const list = LISTS[id];
  const uri = vocabularyUri(id, concept.id);
  const same = concept.links?.exact ?? [];
  const guide = id === 'muscles' ? MUSCLES.find((m) => list.find(m)?.id === concept.id) : undefined;
  const exercises = id === 'exercise-families' ? await exercisesOf(concept) : [];
  const trainedBy = id === 'muscles' ? LISTS['exercise-families'].terms.filter((f) => f.muscles?.includes(concept.id)).map((f) => f.id) : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'DefinedTerm',
            '@id': uri,
            url: uri,
            name: concept.label,
            termCode: concept.id,
            description: concept.definition,
            ...(concept.alt && { alternateName: concept.alt }),
            ...(same.length > 0 && { sameAs: same }),
            inDefinedTermSet: vocabularyUri(id),
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Fitness vocabulary', item: vocabularyUri() },
              { '@type': 'ListItem', position: 2, name: list.title, item: vocabularyUri(id) },
              { '@type': 'ListItem', position: 3, name: concept.label, item: uri },
            ],
          },
        ]}
      />
      <Link href={vocabularyPath(id)} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {list.title}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{concept.label}</h1>
      <p className="mt-3 text-lg">{concept.definition}</p>
      {concept.deprecated && (
        <p className="mt-3 rounded-xl border bg-card p-4">
          This term is no longer used.
          {concept.replacedBy && <> Use <Link href={vocabularyPath(id, concept.replacedBy)} className="font-medium text-brand-primary underline underline-offset-4">{list.get(concept.replacedBy)!.label}</Link>.</>}
        </p>
      )}

      <dl className="mt-8 space-y-6">
        {concept.alt && (
          <div>
            <dt className="text-sm text-muted-foreground">Also called</dt>
            <dd className="mt-1 font-medium">{concept.alt.join(', ')}</dd>
          </div>
        )}
        {concept.labels && (
          <div>
            <dt className="text-sm text-muted-foreground">In other languages</dt>
            <dd className="mt-1">
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {Object.entries(concept.labels).map(([lang, [name]]) => (
                  <li key={lang}><span className="text-muted-foreground">{LANGUAGE.of(lang)}:</span> <span lang={lang} className="font-medium">{name}</span></li>
                ))}
              </ul>
            </dd>
          </div>
        )}
        {concept.unit && (
          <div>
            <dt className="text-sm text-muted-foreground">Unit</dt>
            <dd className="mt-1 font-medium">{concept.unit}</dd>
          </div>
        )}
        <Links title="Part or kind of" list={id} ids={concept.broader} />
        <Links title="Includes" list={id} ids={list.below(concept.id)} />
        <Links title="Main muscle" list="muscles" ids={concept.muscles} />
        <Links title="Movement pattern" list="movement-patterns" ids={concept.pattern} />
        <Links title="Mechanics" list="mechanics" ids={concept.mechanics} />
        <Links title="Kind of training" list="training-types" ids={concept.training} />
        <Links title="Goal" list="goals" ids={concept.goal} />
        <Links title="Body area" list="body-areas" ids={concept.area} />
        <Links title="Exercises that mainly work it" list="exercise-families" ids={trainedBy} />
      </dl>

      {guide && (
        <Link href={musclePath(guide)} className="mt-8 inline-flex min-h-11 items-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-primary-hover">
          {capital(muscleExercises(guide))}, step by step
        </Link>
      )}
      {exercises.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-bold">Exercises, step by step</h2>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {exercises.map((e) => (
              <li key={e.slug} className="border-b">
                <Link href={exercisePath(e.slug)} prefetch={false} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:text-brand-primary">
                  <span className="font-medium">{e.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{e.level}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {same.length > 0 && (
        <p className="mt-10 text-sm text-muted-foreground">
          The same term in other open vocabularies:{' '}
          {same.map((u, i) => (
            <span key={u}>{i > 0 && ', '}<a href={u} rel="noopener" className="font-medium text-brand-primary underline underline-offset-4">{siteName(u)}</a></span>
          ))}
        </p>
      )}
      <p className={`${same.length > 0 ? 'mt-2' : 'mt-10'} break-all text-sm text-muted-foreground`}>Permanent address: {uri}</p>
    </div>
  );
}
