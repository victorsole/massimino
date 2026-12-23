import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/core';
import { NotificationsPage } from '@/components/notifications/notifications_page';

export const metadata: Metadata = { title: 'Notifications', robots: { index: false } };

export default async function Page() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect('/login?callbackUrl=/notifications');
  return <NotificationsPage />;
}
