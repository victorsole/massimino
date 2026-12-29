import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { appUrl } from '@/lib/app-url';
import { programmePath } from '@/lib/programme_page';
import { publicProgrammes } from '@/services/workout/catalogue';

export const dynamic = 'force-dynamic';

const title = 'Training Programs';
const headTitle = 'Training Programs for Strength, Muscle and Fat Loss';
const description =
  'Training programs on Massimino: strength, muscle, fat loss, cardio, mobility, Hyrox, castellers and training around an injury. See every workout before you start.';

export const metadata: Metadata = {
  title: headTitle,
  description,
  alternates: { canonical: '/programs' },
  openGraph: { title: `${headTitle} | Massimino`, description, type: 'website', url: '/programs', images: ['/opengraph-image'] },
};

export default async function ProgramsPage() {
  const groups = await publicProgrammes();
  const all = groups.flatMap((group) => group.programmes);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'CollectionPage',
            '@id': `${appUrl()}/programs`,
            url: `${appUrl()}/programs`,
            name: title,
            description,
            inLanguage: 'en',
            publisher: { '@id': organisationId() },
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: all.length,
              itemListElement: all.map((programme, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: programme.name,
                url: `${appUrl()}${programmePath(programme.id)}`,
              })),
            },
          },
        ]}
      />
      <h1 className="text-3xl font-bold tracking-tight">Training Programs</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        {all.length} programs, from two weeks to several months. Open one to see every workout, the equipment it needs and who it is for.
      </p>

      {groups.map((group) => (
        <section key={group.title} className="mt-10">
          <h2 className="mb-4 text-xl font-bold">{group.title}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.programmes.map((programme) => (
              <li key={programme.id}>
                <Link
                  href={programmePath(programme.id)}
                  prefetch={false}
                  className="flex h-full flex-col rounded-card border bg-card p-5 shadow-sm transition-colors hover:border-brand-primary"
                >
                  <h3 className="font-semibold text-brand-primary">{programme.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {programme.level} · {programme.duration}
                  </p>
                  <p className="mt-3 text-sm">{programme.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
