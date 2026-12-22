'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';

/** Sign-up call to action; members already have an account, so they get Discover instead. */
export function JoinLink({ label, className }: { label: string; className: string }) {
  const { status } = useSession();
  const signedIn = status === 'authenticated';
  return (
    <Link href={signedIn ? '/massiminos' : '/signup'} className={className}>
      {signedIn ? 'Discover people' : label}
    </Link>
  );
}
