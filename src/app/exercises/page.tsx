import type { Metadata } from 'next';
import Link from 'next/link';
import { MuscleLinks } from '@/components/exercises/muscle_links';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import { capital, muscleExercises, musclePath, MUSCLES } from '@/lib/exercise_page';
import ExerciseLibrary from './exercise_library';

const title = 'Exercise Library by Muscle and Equipment';
const description =
  'Browse the Massimino exercise library: movements by muscle group, equipment and difficulty, with form cues and safety guidance.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/exercises' },
  openGraph: { title: `${title} | Massimino`, description, type: 'website', url: '/exercises', images: ['/opengraph-image'] },
};

export default function ExercisesPage() {
  return (
    <>
      <JsonLd
        data={[
          {
            '@type': 'CollectionPage',
            '@id': `${appUrl()}/exercises`,
            url: `${appUrl()}/exercises`,
            name: title,
            description,
            inLanguage: 'en',
            publisher: { '@id': organisationId() },
            hasPart: MUSCLES.map((muscle) => ({ '@type': 'CollectionPage', name: capital(muscleExercises(muscle)), url: `${appUrl()}${musclePath(muscle)}` })),
          },
        ]}
      />
      <ExerciseLibrary />
      <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <MuscleLinks title="Exercises by muscle" />
        <p className="mt-6 text-sm text-muted-foreground">
          Not sure what a word means? Look it up in the <Link href="/vocabulary" className="font-medium text-brand-primary underline underline-offset-4">fitness vocabulary</Link>.
        </p>
      </div>
    </>
  );
}
