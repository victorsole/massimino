import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ArrowLeft } from 'lucide-react';
import { authOptions } from '@/core';
import { appUrl } from '@/lib/app-url';
import { isoWeeks, programmePath, shortText } from '@/lib/programme_page';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { ProgramGoals, ProgramHero, ProgramSafety, ProgramSchedule, ProgramSidebar, ShareBar } from '@/components/programs';
import { exercisePath } from '@/lib/exercise_page';
import { guidesFor } from '@/services/workout/public_exercises';
import { programmePhoto } from '@/services/media/programme_photo';
import { programmeOverview } from '@/services/workout/overview';

type Props = { params: Promise<{ id: string }> };

// The title and the page ask for the same programme: read it once
const session = cache(() => getServerSession(authOptions));
const load = cache(async (id: string) => programmeOverview(id, await session()));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const programme = await load((await params).id);
  if (!programme) return { title: 'Program not found | Massimino', robots: { index: false } };
  // Length helps people choose; long names have no room for it
  const named = programme.name.length <= 34 && !/week/i.test(programme.name) ? `${programme.name}: ${programme.duration.toLowerCase()}` : programme.name;
  const title = `${named} | Massimino`;
  const description = shortText(programme.description);
  const url = programmePath(programme.id);
  // openGraph here replaces the layout's, so it names the default card again
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'website', images: ['/opengraph-image'] } };
}

export default async function ProgramPage({ params }: Props) {
  const programme = await load((await params).id);
  if (!programme) notFound();
  const { facts } = programme;
  const [photo, guides] = await Promise.all([
    programmePhoto(programme.id, programme.name),
    guidesFor(programme.weeks.flatMap((week) => week.days.flatMap((day) => day.exercises.map((e) => e.exerciseId)))),
  ]);
  const url = `${appUrl()}${programmePath(programme.id)}`;
  // The list in the workout log needs an account; visitors go back to the public one
  const list = (await session())?.user ? '/workout-log?tab=programs' : '/programs';

  return (
    <div className="min-h-screen">
      <JsonLd
        data={[
          {
            '@type': 'ExercisePlan',
            '@id': url,
            url,
            name: programme.name,
            description: shortText(programme.description, 300),
            inLanguage: 'en',
            isAccessibleForFree: true,
            intensity: programme.level,
            activityDuration: isoWeeks(programme.duration),
            activityFrequency: programme.perWeek ? `${programme.perWeek} workouts a week` : undefined,
            dateModified: programme.updatedAt.toISOString(),
            publisher: { '@id': organisationId() },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Training Programs', item: `${appUrl()}/programs` },
              { '@type': 'ListItem', position: 2, name: programme.name, item: url },
            ],
          },
        ]}
      />
      <div className="border-b bg-card px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <Link href={list} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Programs
          </Link>
        </div>
      </div>

      <ProgramHero programme={programme} photo={photo} />
      <ShareBar programName={programme.name} programUrl={url} />

      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
        <div className="mb-6 space-y-4 empty:hidden">
          <ProgramSafety lists={facts.safety.filter((list) => list.tone === 'stop')} />
        </div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0">
            <ProgramGoals goals={facts.goals} notGoals={facts.notGoals} />
            <ProgramSchedule programId={programme.id} weeks={programme.weeks} />
            {guides.length > 0 && (
              <section className="mt-8" aria-labelledby="guides">
                <h2 id="guides" className="text-xl font-bold">How to do the exercises</h2>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {guides.map((guide) => (
                    <li key={guide.slug}>
                      <Link href={exercisePath(guide.slug)} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium hover:border-brand-primary">
                        {guide.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <ProgramSidebar programme={programme} />
        </div>
      </div>
    </div>
  );
}
