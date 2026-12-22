import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/core';
import { MeetingsClient } from './meetings_client';

export const metadata: Metadata = { title: 'Meetings', robots: { index: false } };

export default async function MeetingsPage(props: { searchParams: Promise<{ with?: string }> }) {
  const searchParams = await props.searchParams;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login?callbackUrl=/meetings');
  return <MeetingsClient withPerson={searchParams.with ?? null} />;
}
