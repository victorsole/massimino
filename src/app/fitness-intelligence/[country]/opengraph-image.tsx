import { notFound } from 'next/navigation';
import { ATLAS_LAYERS, formatLayerValue } from '@/data/fitness/atlas_layers';
import { countryOf, inSentence } from '@/data/fitness/country_page';
import { CARD, shareCard } from '../components/share_card';

export const { size, contentType } = CARD;
export const alt = 'Fitness and sport in one country, in figures';

/** The first three of these that the country has */
const FIRST = ['penetration', 'members', 'regular_sport', 'who_guideline', 'sport_emp_share', 'medals'];

export default async function Image({ params }: { params: Promise<{ country: string }> }) {
  const country = countryOf((await params).country);
  if (!country) notFound();
  const layers = FIRST.flatMap((id) => ATLAS_LAYERS.find((l) => l.id === id && country.values[id] !== undefined) ?? []).slice(0, 3);
  return shareCard(`Fitness and sport in ${inSentence(country.name)}`, layers.map((l) => ({ value: formatLayerValue(l, country.values[l.id]!), label: l.label })));
}
