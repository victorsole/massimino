import { redirect } from 'next/navigation';

/** Settings live in the dashboard. This address stays for links that were shared or kept. */
export default async function SettingsPage(props: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await props.searchParams;
  redirect(`/dashboard/settings${tab ? `?tab=${encodeURIComponent(tab)}` : ''}`);
}
