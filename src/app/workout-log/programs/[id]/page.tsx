import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { ArrowLeft } from 'lucide-react';
import { authOptions } from '@/core';
import { appUrl } from '@/lib/app-url';
import { ProgramGoals, ProgramHero, ProgramSafety, ProgramSchedule, ProgramSidebar, ShareBar } from '@/components/programs';
import { programmeOverview } from '@/services/workout/overview';

type Props = { params: Promise<{ id: string }> };

// The title and the page ask for the same programme: read it once
const load = cache(async (id: string) => programmeOverview(id, await getServerSession(authOptions)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const programme = await load((await params).id);
  if (!programme) return { title: 'Program not found | Massimino', robots: { index: false } };
  const title = `${programme.name} | Massimino`;
  const description = programme.description.replace(/\s+/g, ' ').slice(0, 160);
  const url = `/workout-log/programs/${programme.id}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

export default async function ProgramPage({ params }: Props) {
  const programme = await load((await params).id);
  if (!programme) notFound();
  const { facts } = programme;

  return (
    <div className="min-h-screen">
      <div className="border-b bg-card px-4 sm:px-6">
        <div className="mx-auto max-w-[1200px]">
          <Link href="/workout-log?tab=programs" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Programs
          </Link>
        </div>
      </div>

      <ProgramHero programme={programme} />
      <ShareBar programName={programme.name} programUrl={`${appUrl()}/workout-log/programs/${programme.id}`} />

      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
        <div className="mb-6 space-y-4 empty:hidden">
          <ProgramSafety lists={facts.safety.filter((list) => list.tone === 'stop')} />
        </div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0">
            <ProgramGoals goals={facts.goals} notGoals={facts.notGoals} />
            <ProgramSchedule programId={programme.id} weeks={programme.weeks} />
          </div>
          <ProgramSidebar programme={programme} />
        </div>
      </div>
    </div>
  );
}
