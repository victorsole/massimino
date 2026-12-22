'use client';

import { useSession } from 'next-auth/react';
import BusinessDashboard from '@/components/trainer/business_dashboard';

export default function BusinessPage() {
  const { data: session } = useSession();

  // The payment endpoints accept trainer accounts only: say so instead of offering
  // a "Connect with Stripe" button that would be refused
  if (session && session.user?.role !== 'TRAINER') {
    return (
      <div className="bg-white rounded-2xl shadow-sm p-6 max-w-xl">
        <h1 className="text-lg font-semibold text-gray-900">Business is for trainer accounts</h1>
        <p className="mt-2 text-sm text-gray-600">
          Plans, packages and payments from athletes need a trainer account. Yours is{' '}
          {session.user?.role === 'ADMIN' ? 'an administrator' : 'an athlete'} account.
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <BusinessDashboard />
    </div>
  );
}
