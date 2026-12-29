import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { JsonLd, organisationId } from '@/components/seo/json_ld';
import { ATLAS_LAYERS, ATLAS_THEMES, formatLayerValue } from '@/data/fitness/atlas_layers';
import { COUNTRIES, countryAnswers, countryOf, countryPath, countrySlug, inSentence, ordinal, rank } from '@/data/fitness/country_page';
import { appUrl } from '@/lib/app-url';
import { shortText } from '@/lib/programme_page';
import { Answers, answersData } from '../components/answers';
import { CountryLinks } from '../components/country_links';

type Props = { params: Promise<{ country: string }> };

export const generateStaticParams = () => COUNTRIES.map((c) => ({ country: countrySlug(c.name) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const country = countryOf((await params).country);
  if (!country) return { title: 'Page not found', robots: { index: false } };
  const title = `Fitness in ${inSentence(country.name)}: Gym and Sport Statistics`;
  const description = shortText(countryAnswers(country)[0]!.answer.replace(/ \([^)]*\)$/, '') + ' See the fitness market, weekly exercise, sport jobs and medals too.', 160);
  const url = countryPath(country);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: 'article', images: ['/opengraph-image'] } };
}

export default async function CountryPage({ params }: Props) {
  const country = countryOf((await params).country);
  if (!country) notFound();
  const name = inSentence(country.name);
  const answers = countryAnswers(country);
  const url = `${appUrl()}${countryPath(country)}`;
  const layers = ATLAS_LAYERS.filter((layer) => country.values[layer.id] !== undefined);
  const sources = [...new Map(layers.map((layer) => [layer.source.name, layer.source])).values()];

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <JsonLd
        data={[
          {
            '@type': 'WebPage',
            '@id': url,
            url,
            name: `Fitness and sport in ${name}`,
            inLanguage: 'en',
            about: { '@type': 'Country', name: country.name },
            isPartOf: { '@id': `${appUrl()}/fitness-intelligence#dataset` },
            publisher: { '@id': organisationId() },
          },
          answersData(answers, url),
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Fitness Intelligence', item: `${appUrl()}/fitness-intelligence` },
              { '@type': 'ListItem', position: 2, name: country.name, item: url },
            ],
          },
        ]}
      />
      <Link href="/fitness-intelligence" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-brand-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Fitness Intelligence
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Fitness and sport in {name}</h1>

      <Answers title="In short" answers={answers} />

      <h2 className="mt-12 text-xl font-bold">All the figures</h2>
      <div className="mt-4 overflow-x-auto rounded-card border bg-card" tabIndex={0} role="region" aria-label={`All the figures for ${name}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="p-3 font-medium">Figure</th>
              <th scope="col" className="p-3 text-right font-medium">{country.name}</th>
              <th scope="col" className="hidden p-3 text-right font-medium sm:table-cell">Compare with</th>
              <th scope="col" className="p-3 text-right font-medium">Place</th>
            </tr>
          </thead>
          {ATLAS_THEMES.map((theme) => {
            const rows = layers.filter((layer) => layer.theme === theme.id);
            return rows.length === 0 ? null : (
              <tbody key={theme.id}>
                <tr className="bg-muted">
                  <th scope="colgroup" colSpan={4} className="p-3 text-left font-semibold">{theme.label}</th>
                </tr>
                {rows.map((layer) => {
                  const place = rank(country, layer.id)!;
                  const compare = layer.reference && `${layer.reference.label} ${formatLayerValue(layer, layer.reference.value)}`;
                  return (
                    <tr key={layer.id} className="border-t">
                      <th scope="row" className="p-3 text-left font-normal">
                        {layer.label}
                        {compare && <span className="block text-xs text-muted-foreground sm:hidden">{compare}</span>}
                      </th>
                      <td className="p-3 text-right font-semibold tabular-nums">{formatLayerValue(layer, country.values[layer.id]!)}</td>
                      <td className="hidden p-3 text-right tabular-nums text-muted-foreground sm:table-cell">{compare}</td>
                      <td className="p-3 text-right tabular-nums">{ordinal(place.place)} of {place.of}</td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
      <div className="mt-4 space-y-1 text-xs text-muted-foreground">
        {[...new Set(layers.flatMap((layer) => layer.note ?? []))].map((note) => <p key={note}>{note}</p>)}
        <p>Place 1 is the highest figure among the countries that have one.</p>
        <p>
          Sources:{' '}
          {sources.map((source, i) => (
            <span key={source.name}>
              {i > 0 && '; '}
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{source.name}</a> ({source.year})
            </span>
          ))}
          .
        </p>
      </div>

      <Link
        href="/fitness-intelligence#atlas"
        className="mt-6 inline-flex min-h-11 items-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-brand-primary-dark"
      >
        Compare countries on the map
      </Link>

      <CountryLinks title="Other countries" except={country.iso_code} />
    </div>
  );
}
