import { notFound } from 'next/navigation';
import { formatLayerValue } from '@/data/fitness/atlas_layers';
import { rankedCountries, rankingOf } from '@/data/fitness/ranking_page';
import { CARD, shareCard } from '../../components/share_card';

export const { size, contentType } = CARD;
export const alt = 'The first three countries of this ranking';

export default async function Image({ params }: { params: Promise<{ measure: string }> }) {
  const ranking = rankingOf((await params).measure);
  if (!ranking) notFound();
  const top = rankedCountries(ranking.layer).slice(0, 3);
  return shareCard(ranking.title, top.map(({ country, value }) => ({ value: formatLayerValue(ranking.layer, value), label: country.name })));
}
