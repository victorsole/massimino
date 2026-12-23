import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Delete your account',
  description: 'How to delete your Massimino account and what happens to your data.',
  alternates: { canonical: '/account/delete' },
};

/** Public: the app stores ask for an address where anyone can read how to delete an account. */
export default function DeleteAccountPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 text-gray-800">
      <h1 className="text-3xl font-bold text-brand-primary">Delete your Massimino account</h1>
      <ol className="mt-6 list-decimal space-y-2 pl-5">
        <li>Sign in to Massimino.</li>
        <li>Open Settings, then Privacy.</li>
        <li>Under Your data, choose to delete your account and confirm.</li>
      </ol>
      <Button className="mt-6 min-h-11" asChild>
        <Link href="/settings?tab=privacy">Open Settings</Link>
      </Button>
      <p className="mt-6">
        You cannot sign in any more? Write to{' '}
        <a href="mailto:hello@beresol.eu" className="font-medium text-brand-primary underline">hello@beresol.eu</a>{' '}
        from the email address of your account.
      </p>

      <h2 className="mt-10 text-xl font-semibold text-brand-primary">What happens to your data</h2>
      <p className="mt-3">
        You are signed out at once. We keep your data for 30 days, so that a deletion made by mistake can be reversed. After 30 days:
      </p>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li>Your profile, contact details, photos, body metrics, nutrition logs, AI coach conversations and messages you sent are permanently erased.</li>
        <li>Your training history is kept only in anonymised form, no longer linked to you.</li>
        <li>Payment records are kept only where tax or legal rules require it.</li>
        <li>Safety-related reports can be kept for up to 7 years.</li>
      </ul>
      <p className="mt-6">
        You can also download your data first, on the same page. More in our{' '}
        <Link href="/privacy" className="font-medium text-brand-primary underline">Privacy Policy</Link>.
      </p>
    </main>
  );
}
