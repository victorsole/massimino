import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { MuscleLinks } from '@/components/exercises/muscle_links';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import { capital, equipmentName, exercisePath, inWords, muscleExercises, muscleOf, musclePath } from '@/lib/exercise_page';
import { publicExercises, type PublicExercise } from '@/services/workout/public_exercises';

type Props = { params: Promise<{ muscle: string }> };

export const revalidate = 86400;
export const generateStaticParams = () => [];

function byEquipment(exercises: PublicExercise[]): [string, PublicExercise[]][] {
  const groups = new Map<string, PublicExercise[]>();
  for (const e of exercises) {
    const key = capital(equipmentName(e.equipment[0] ?? 'other'));
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const muscle = muscleOf((await params).muscle);
  if (!muscle) return { title: 'Page not found', robots: { index: false } };
  const exercises = await publicExercises(muscle);
  const title = `${muscleExercises(muscle).split(' ').map(capital).join(' ')}, Step by Step`;
  const description = `${exercises.length} exercises for the ${muscle}, with ${inWords(byEquipment(exercises).slice(0, 3).map(([name]) => name.toLowerCase()))}. Each one has a photo, the steps, the level and the other muscles it works.`;
  const url = musclePath(muscle);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website', images: ['/opengraph-image'] } };
}

export default async function MusclePage({ params }: Props) {
  const muscle = muscleOf((await params).muscle);
  if (!muscle) notFound();
  const exercises = await publicExercises(muscle);
  const url = `${appUrl()}${musclePath(muscle)}`;
  const beginners = exercises.filter((e) => e.level === 'Beginner').length;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'CollectionPage',
            '@id': url,
            url,
            name: capital(muscleExercises(muscle)),
            inLanguage: 'en',
            publisher: { '@id': organisationId() },
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: exercises.length,
              itemListElement: exercises.map((e, i) => ({ '@type': 'ListItem', position: i + 1, name: e.name, url: `${appUrl()}${exercisePath(e.slug)}` })),
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Exercises', item: `${appUrl()}/exercises` },
              { '@type': 'ListItem', position: 2, name: capital(muscleExercises(muscle)), item: url },
            ],
          },
        ]}
      />
      <Link href="/exercises" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Exercises
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{capital(muscleExercises(muscle))}</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {exercises.length} exercises that mainly work the {muscle}{beginners > 0 && `, ${beginners} of them for beginners`}. Open one for the steps.
      </p>

      {byEquipment(exercises).map(([equipment, list]) => (
        <section key={equipment} className="mt-8">
          <h2 className="mb-3 text-xl font-bold">{equipment}</h2>
          <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((e) => (
              <li key={e.slug} className="border-b">
                <Link href={exercisePath(e.slug)} prefetch={false} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:text-brand-primary">
                  <span className="font-medium">{e.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{e.level}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <MuscleLinks title="Other muscles" except={muscle} />
    </div>
  );
}
