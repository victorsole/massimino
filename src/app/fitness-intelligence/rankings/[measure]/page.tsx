import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { formatLayerValue } from '@/data/fitness/atlas_layers';
import { COUNTRIES, countryPath } from '@/data/fitness/country_page';
import { RANKINGS, rankedCountries, rankingAnswer, rankingOf, rankingPath } from '@/data/fitness/ranking_page';
import { appUrl } from '@/lib/app-url';
import { shortText } from '@/lib/programme_page';
import { Answers, answersData } from '../../components/answers';
import { RankingLinks } from '../../components/ranking_links';
import { SourceList } from '../../components/source_list';

type Props = { params: Promise<{ measure: string }> };

export const generateStaticParams = () => RANKINGS.map((r) => ({ measure: r.slug }));

const HAS_PAGE = new Set(COUNTRIES.map((c) => c.iso_code));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ranking = rankingOf((await params).measure);
  if (!ranking) return { title: 'Page not found', robots: { index: false } };
  const { title } = ranking;
  const description = shortText(rankingAnswer(ranking).answer, 160);
  const url = rankingPath(ranking.layer.id);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'article' } };
}

export default async function RankingPage({ params }: Props) {
  const ranking = rankingOf((await params).measure);
  if (!ranking) notFound();
  const { layer, title } = ranking;
  const rows = rankedCountries(layer);
  const most = rows[0]!.value;
  const answers = [rankingAnswer(ranking)];
  const url = `${appUrl()}${rankingPath(layer.id)}`;

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'Dataset',
            '@id': `${url}#dataset`,
            url,
            name: title,
            description: `${layer.question} ${answers[0]!.answer}`,
            inLanguage: 'en',
            isAccessibleForFree: true,
            creator: { '@id': organisationId() },
            publisher: { '@id': organisationId() },
            dateModified: layer.source.readOn,
            spatialCoverage: { '@type': 'Place', name: 'Europe' },
            variableMeasured: { '@type': 'PropertyValue', name: layer.label, description: layer.question, ...(layer.unit && { unitText: layer.unit }) },
            isPartOf: { '@id': `${appUrl()}/fitness-intelligence#dataset` },
            isBasedOn: { '@type': 'CreativeWork', name: layer.source.name, url: layer.source.url, creditText: layer.source.licence },
          },
          answersData(answers, url),
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Fitness Intelligence', item: `${appUrl()}/fitness-intelligence` },
              { '@type': 'ListItem', position: 2, name: layer.label, item: url },
            ],
          },
        ]}
      />
      <Link href="/fitness-intelligence" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Fitness Intelligence
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{title}</h1>

      <Answers title="In short" answers={answers} />

      <h2 className="mt-12 text-xl font-bold">All the countries</h2>
      <div className="mt-4 overflow-x-auto rounded-card border bg-card" tabIndex={0} role="region" aria-label={title}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="w-16 p-3 font-medium">Place</th>
              <th scope="col" className="p-3 font-medium">Country</th>
              <th scope="col" className="p-3 text-right font-medium">{layer.label}</th>
              <td className="hidden w-2/5 p-3 sm:table-cell" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ country, value, place }) => (
              <tr key={country.iso_code} className="border-t">
                <td className="p-3 tabular-nums text-muted-foreground">{place}</td>
                <th scope="row" className="p-3 text-left font-normal">
                  {HAS_PAGE.has(country.iso_code) ? (
                    <Link href={countryPath(country)} prefetch={false} className="font-medium text-brand-primary underline underline-offset-2 hover:no-underline">
                      {country.name}
                    </Link>
                  ) : (
                    country.name
                  )}
                </th>
                <td className="p-3 text-right font-semibold tabular-nums">{formatLayerValue(layer, value)}</td>
                <td className="hidden p-3 sm:table-cell" aria-hidden>
                  <div className="h-2 rounded-full bg-brand-primary" style={{ width: `${Math.max(0, (value / most) * 100)}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SourceList layers={[layer]} />

      <Link
        href="/fitness-intelligence#atlas"
        className="mt-6 inline-flex min-h-11 items-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-brand-primary-dark"
      >
        Compare countries on the map
      </Link>

      <RankingLinks title="Other rankings" except={layer.id} />
    </div>
  );
}
