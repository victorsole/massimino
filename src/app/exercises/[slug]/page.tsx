import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ExercisePhoto } from '@/components/exercises/exercise_photo';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import { exerciseImageUrl } from '@/lib/exercise-image';
import { capital, equipmentName, exercisePath, exerciseSteps, inWords, muscleExercises, musclePath, MUSCLES } from '@/lib/exercise_page';
import { shortText } from '@/lib/programme_page';
import { LISTS, vocabularyPath } from '@/lib/vocabulary';
import { familyOf } from '@/lib/vocabulary/family';
import { publicExercise, publicExercises } from '@/services/workout/public_exercises';

type Props = { params: Promise<{ slug: string }> };

// Written on the first visit and kept for a day
export const revalidate = 86400;
export const generateStaticParams = () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const exercise = await publicExercise((await params).slug);
  if (!exercise) return { title: 'Exercise not found', robots: { index: false } };
  // With the brand behind it, a title over 70 characters is cut off in the results
  const { length } = exercise.name;
  const title = `${exercise.name}${length <= 44 ? ': How to Do It' : ''}${length <= 20 ? ' and Muscles Worked' : ''}`;
  const description = shortText(`${exercise.name} step by step. Works the ${inWords(exercise.muscles)}. ${exercise.level} level, ${inWords(exercise.equipment.map(equipmentName))}.`);
  const url = exercisePath(exercise.slug);
  const image = exerciseImageUrl(exercise.image);
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(!exercise.full && { robots: { index: false, follow: true } }),
    openGraph: { title, description, url, type: 'article', images: [image ?? '/opengraph-image'] },
  };
}

export default async function ExercisePage({ params }: Props) {
  const exercise = await publicExercise((await params).slug);
  if (!exercise) notFound();
  const main = exercise.muscles[0];
  const steps = exerciseSteps(exercise.instructions);
  const image = exerciseImageUrl(exercise.image);
  const url = `${appUrl()}${exercisePath(exercise.slug)}`;
  // Same main muscle; the ones with the same equipment first
  const similar = (main ? await publicExercises(main) : [])
    .filter((e) => e.slug !== exercise.slug && e.full)
    .sort((a, b) => Number(b.equipment[0] === exercise.equipment[0]) - Number(a.equipment[0] === exercise.equipment[0]))
    .slice(0, 6);
  const families = LISTS['exercise-families'];
  const family = families.get(familyOf(exercise.name, families) ?? '');
  const hub = main && MUSCLES.includes(main) ? main : null;

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          ...(steps.length
            ? [{
                '@type': 'HowTo',
                '@id': url,
                url,
                name: `How to do the ${exercise.name}`,
                inLanguage: 'en',
                ...(image && { image: image.startsWith('/') ? `${appUrl()}${image}` : image }),
                tool: exercise.equipment.filter((e) => e !== 'body only').map((e) => ({ '@type': 'HowToTool', name: equipmentName(e) })),
                step: steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
                publisher: { '@id': organisationId() },
              }]
            : []),
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { name: 'Exercises', item: `${appUrl()}/exercises` },
              ...(hub ? [{ name: capital(muscleExercises(hub)), item: `${appUrl()}${musclePath(hub)}` }] : []),
              { name: exercise.name, item: url },
            ].map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, ...crumb })),
          },
        ]}
      />
      <Link href={hub ? musclePath(hub) : '/exercises'} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {hub ? capital(muscleExercises(hub)) : 'Exercises'}
      </Link>

      <h1 className="mt-2 text-3xl font-bold tracking-tight">{exercise.name}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {main ? `This exercise works the ${inWords(exercise.muscles)}.` : 'An exercise from the Massimino library.'}
      </p>

      <div className="mt-6 grid gap-8 md:grid-cols-[1fr_320px]">
        <section aria-labelledby="how-to" className="order-2 md:order-1">
          <h2 id="how-to" className="text-xl font-bold">How to do it</h2>
          {steps.length ? (
            <ol className="mt-4 list-decimal space-y-3 pl-5 marker:font-semibold marker:text-brand-primary">
              {steps.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
            </ol>
          ) : (
            <p className="mt-4 text-muted-foreground">There are no written steps for this exercise yet.</p>
          )}
          <p className="mt-6 text-sm text-muted-foreground">
            Stop if it hurts. This is general fitness information, not medical advice.
          </p>
          <Link
            href={`/exercises?exerciseId=${encodeURIComponent(exercise.id)}`}
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-brand-primary-dark"
          >
            Open it in the exercise library
          </Link>
        </section>

        <aside className="order-1 space-y-4 md:order-2">
          {image && <ExercisePhoto src={image} alt={`${exercise.name}, starting position`} />}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-card border bg-card p-5 text-sm">
            <dt className="text-muted-foreground">Main muscle</dt>
            <dd className="font-medium">{main ? capital(main) : 'Not recorded'}</dd>
            {exercise.muscles.length > 1 && (
              <>
                <dt className="text-muted-foreground">Also works</dt>
                <dd className="font-medium">{capital(inWords(exercise.muscles.slice(1)))}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Equipment</dt>
            <dd className="font-medium">{capital(inWords(exercise.equipment.map(equipmentName)))}</dd>
            {family && (
              <>
                <dt className="text-muted-foreground">Kind of</dt>
                <dd className="font-medium">
                  <Link href={vocabularyPath('exercise-families', family.id)} prefetch={false} className="text-brand-primary underline underline-offset-4">{family.label}</Link>
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">Level</dt>
            <dd className="font-medium">{exercise.level}</dd>
          </dl>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-12" aria-labelledby="similar">
          <h2 id="similar" className="text-xl font-bold">More {muscleExercises(main!)}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((e) => (
              <li key={e.slug}>
                <Link href={exercisePath(e.slug)} prefetch={false} className="flex h-full min-h-11 flex-col rounded-card border bg-card p-4 hover:border-brand-primary">
                  <span className="font-semibold text-brand-primary">{e.name}</span>
                  <span className="mt-1 text-xs text-muted-foreground">{capital(inWords(e.equipment.map(equipmentName)))} · {e.level}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
