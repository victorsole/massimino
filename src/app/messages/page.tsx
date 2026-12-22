import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MessagesClient } from './messages_client';

export const metadata: Metadata = { title: 'Messages' };

export default function MessagesPage() {
  return (
    <Suspense>
      <MessagesClient />
    </Suspense>
  );
}
