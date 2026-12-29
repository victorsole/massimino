import { EUROPE_TOTALS } from '@/types/fitness_data';
import { CARD, shareCard } from './components/share_card';

export const { size, contentType } = CARD;
export const alt = 'European fitness statistics by country: members, market size and gym penetration';

export default function Image() {
  return shareCard('European Fitness Statistics by Country', [
    { value: `${(EUROPE_TOTALS.total_members / 1e6).toFixed(1)}M`, label: 'gym members' },
    { value: `€${(EUROPE_TOTALS.total_market_eur / 1e9).toFixed(1)}B`, label: 'fitness market' },
    { value: `${EUROPE_TOTALS.average_penetration}%`, label: 'of people have a gym membership' },
  ]);
}
