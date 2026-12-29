// src/app/page.tsx
// Server entry for the homepage so it can carry head metadata; the page itself
// is the client component in home_page.tsx.

import type { Metadata } from 'next';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import { SOCIAL_PAGES } from '@/lib/social_pages';
import HomePage from './home_page';

export const metadata: Metadata = {
  title: { absolute: 'Massimino - Safe Workouts, Training Programs and Workout Log' },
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
            alternateName: 'massimino.fitness',
            url: appUrl(),
            logo: `${appUrl()}/icons/icon-512x512.png`,
            slogan: 'Safe Workouts for Everyone',
            description:
              'Massimino is a safety-first fitness community where athletes and personal trainers log workouts, follow training programmes and connect.',
            sameAs: ['https://github.com/Beresol-BV/massimino'],
            email: 'hello@beresol.eu',
            parentOrganization: {
              '@type': 'Organization',
              name: 'Beresol BV',
              url: 'https://beresol.eu',
              sameAs: [...SOCIAL_PAGES.map(({ url }) => url), 'https://github.com/Beresol-BV'],
            },
          },
          {
            '@type': 'WebSite',
            '@id': `${appUrl()}/#website`,
            name: 'Massimino',
            alternateName: 'massimino.fitness',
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
