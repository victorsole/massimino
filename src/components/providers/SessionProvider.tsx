'use client';

import { useEffect } from 'react';
import { SessionProvider as NextAuthSessionProvider, useSession } from 'next-auth/react';
import { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

/**
 * Without a connection the session cannot be read, and NextAuth then takes the person for signed out and never asks
 * again. This asks once the connection is back, through the message NextAuth's own tabs send each other.
 */
function AskAgainOnline() {
  const { status } = useSession();
  useEffect(() => {
    if (status !== 'unauthenticated') return;
    const ask = () => {
      const newValue = JSON.stringify({ event: 'session', data: { trigger: 'online' } });
      window.dispatchEvent(new StorageEvent('storage', { key: 'nextauth.message', newValue }));
    };
    window.addEventListener('online', ask);
    return () => window.removeEventListener('online', ask);
  }, [status]);
  return null;
}

export default function SessionProvider({ children }: Props) {
  return (
    <NextAuthSessionProvider>
      <AskAgainOnline />
      {children}
    </NextAuthSessionProvider>
  );
}
