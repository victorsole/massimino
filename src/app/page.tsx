// src/app/page.tsx
// Server entry for the homepage so it can carry head metadata; the page itself
// is the client component in home_page.tsx.

import type { Metadata } from 'next';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import HomePage from './home_page';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function Page() {
  return (
    <>
      <JsonLd
        data={[
          {
            '@type': 'Organization',
            '@id': organisationId(),
            name: 'Massimino',
            url: appUrl(),
            logo: `${appUrl()}/icons/icon-512x512.png`,
            slogan: 'Safe Workouts for Everyone',
            email: 'hello@beresol.eu',
            parentOrganization: { '@type': 'Organization', name: 'Beresol BV', url: 'https://beresol.eu' },
          },
          {
            '@type': 'WebSite',
            '@id': `${appUrl()}/#website`,
            name: 'Massimino',
            url: appUrl(),
            inLanguage: 'en',
            publisher: { '@id': organisationId() },
          },
        ]}
      />
      <HomePage />
    </>
  );
}
