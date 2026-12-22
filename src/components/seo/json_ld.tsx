import { appUrl } from '@/lib/app-url';

/** Massimino itself, so that every page's data points at one and the same organisation. */
export const organisationId = () => `${appUrl()}/#organization`;

/** Structured data for search engines and assistants. Only what the page also says. */
export function JsonLd({ data }: { data: object[] }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': data });
  // "<" is escaped so that no text can close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, '\\u003c') }} />;
}
